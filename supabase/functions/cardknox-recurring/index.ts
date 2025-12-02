import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const CARDKNOX_RECURRING_API = 'https://api.cardknox.com/v2';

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
      action, // 'create_customer', 'create_payment_method', 'create_schedule', 'cancel_schedule'
      processor_account_id,
      customer_data,
      payment_method_data,
      schedule_data,
      subscription_id
    } = await req.json();

    if (!action || !processor_account_id) {
      throw new Error('Missing required fields');
    }

    console.log(`Processing Cardknox recurring action: ${action}`);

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
      throw new Error('Failed to retrieve payment processor credentials');
    }

    let endpoint = '';
    let requestBody: any = {
      SoftwareName: credentials.xSoftwareName || 'ShulGenius',
      SoftwareVersion: credentials.xSoftwareVersion || '1.0',
    };

    // Handle different actions
    switch (action) {
      case 'create_customer':
        endpoint = '/CreateCustomer';
        requestBody = {
          ...requestBody,
          ...customer_data,
        };
        break;

      case 'create_payment_method':
        endpoint = '/CreatePaymentMethod';
        requestBody = {
          ...requestBody,
          ...payment_method_data,
        };
        break;

      case 'create_schedule':
        endpoint = '/CreateSchedule';
        requestBody = {
          ...requestBody,
          ...schedule_data,
        };
        break;

      case 'cancel_schedule':
        endpoint = '/CancelSchedule';
        requestBody = {
          ...requestBody,
          ScheduleId: schedule_data?.ScheduleId,
        };
        break;

      case 'update_schedule':
        endpoint = '/UpdateSchedule';
        requestBody = {
          ...requestBody,
          ...schedule_data,
        };
        break;

      default:
        throw new Error(`Unsupported action: ${action}`);
    }

    console.log(`Calling Cardknox Recurring API: ${endpoint}`);

    const response = await fetch(`${CARDKNOX_RECURRING_API}${endpoint}`, {
      method: 'POST',
      headers: {
        'Authorization': credentials.xKey,
        'Content-Type': 'application/json',
        'X-Recurring-Api-Version': '2.1',
      },
      body: JSON.stringify(requestBody),
    });

    const result = await response.json();
    
    console.log('Cardknox Recurring API response:', result.Result);

    if (result.Result !== 'S') {
      throw new Error(result.Error || 'Recurring API request failed');
    }

    // Update subscription record with Cardknox IDs if needed
    if (subscription_id && action === 'create_schedule') {
      await supabase
        .from('subscriptions')
        .update({
          processor_subscription_id: result.ScheduleId,
          metadata: {
            cardknox_customer_id: schedule_data?.CustomerId,
            cardknox_payment_method_id: schedule_data?.PaymentMethodId,
          }
        })
        .eq('id', subscription_id);
    }

    console.log('Recurring action processed successfully');

    return new Response(
      JSON.stringify({ 
        success: true,
        result,
        action
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('Error in cardknox-recurring:', error);
    const errorMessage = error instanceof Error ? error.message : 'Recurring action failed';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
