import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      throw new Error('Unauthorized');
    }

    const { 
      transaction_type, // 'refund', 'void', 'credit', 'authonly', 'capture'
      processor_account_id,
      payment_id, // For refund/void operations
      ref_num, // Original transaction reference
      amount,
      reason,
      invoice_id
    } = await req.json();

    if (!transaction_type || !processor_account_id) {
      throw new Error('Missing required fields');
    }

    console.log(`Processing Cardknox ${transaction_type} transaction`);

    // Get user's shul_id
    const { data: userData } = await supabase
      .from('users')
      .select('shul_id')
      .eq('id', user.id)
      .single();

    if (!userData) {
      throw new Error('User not found');
    }

    // Decrypt processor credentials
    const { data: credentials, error: decryptError } = await supabase
      .rpc('decrypt_processor_credentials', {
        p_processor_account_id: processor_account_id
      });

    if (decryptError || !credentials) {
      console.error('Decryption error:', decryptError);
      throw new Error('Failed to retrieve payment processor credentials');
    }

    const cardknoxUrl = 'https://x1.cardknox.com/gatewayjson';
    
    // Build transaction data based on type
    let xCommand = '';
    const cardknoxData: any = {
      xKey: credentials.xKey,
      xVersion: '5.0.0',
      xSoftwareName: credentials.xSoftwareName || 'ShulGenius',
      xSoftwareVersion: credentials.xSoftwareVersion || '1.0',
    };

    switch (transaction_type) {
      case 'refund':
        xCommand = 'cc:refund';
        cardknoxData.xRefNum = ref_num;
        cardknoxData.xAmount = amount.toFixed(2);
        break;
      
      case 'void':
        xCommand = 'cc:void';
        cardknoxData.xRefNum = ref_num;
        break;
      
      case 'credit':
        xCommand = 'cc:credit';
        cardknoxData.xAmount = amount.toFixed(2);
        break;
      
      case 'voidrefund':
        xCommand = 'cc:voidrefund';
        cardknoxData.xRefNum = ref_num;
        break;
      
      default:
        throw new Error(`Unsupported transaction type: ${transaction_type}`);
    }

    cardknoxData.xCommand = xCommand;

    console.log(`Calling Cardknox API with command: ${xCommand}`);

    const cardknoxResponse = await fetch(cardknoxUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(cardknoxData),
    });

    const cardknoxResult = await cardknoxResponse.json();
    
    console.log('Cardknox API response:', cardknoxResult.xResult);

    if (cardknoxResult.xResult !== 'A') {
      throw new Error(cardknoxResult.xError || 'Transaction failed');
    }

    // Update payment record based on transaction type
    if (payment_id) {
      if (transaction_type === 'refund' || transaction_type === 'voidrefund') {
        const { data: payment } = await supabase
          .from('payments')
          .select('*')
          .eq('id', payment_id)
          .single();

        if (payment) {
          await supabase
            .from('payments')
            .update({
              status: 'refunded',
              metadata: {
                ...payment.metadata,
                refund_transaction_id: cardknoxResult.xRefNum,
                refund_date: new Date().toISOString(),
                refund_reason: reason
              }
            })
            .eq('id', payment_id);

          // Update member balance
          const newBalance = (payment.person_balance || 0) + amount;
          await supabase
            .from('people')
            .update({ balance: newBalance })
            .eq('id', payment.person_id);
        }
      }
    }

    console.log('Transaction processed successfully');

    return new Response(
      JSON.stringify({ 
        success: true,
        transaction_id: cardknoxResult.xRefNum,
        transaction_type,
        amount,
        status: 'completed'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('Error in cardknox-transaction:', error);
    const errorMessage = error instanceof Error ? error.message : 'Transaction failed';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
