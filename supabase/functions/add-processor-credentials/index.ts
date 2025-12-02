import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get the authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    // Verify the user
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      throw new Error('Unauthorized');
    }

    // Get request body
    const { processor_account_id, credentials } = await req.json();

    if (!processor_account_id || !credentials) {
      throw new Error('Missing processor_account_id or credentials');
    }

    console.log('Adding encrypted credentials for processor:', processor_account_id);

    // Validate that user has permission to update this processor account
    const { data: processorAccount, error: fetchError } = await supabase
      .from('processor_accounts')
      .select('shul_id')
      .eq('id', processor_account_id)
      .single();

    if (fetchError || !processorAccount) {
      throw new Error('Processor account not found');
    }

    // Verify user belongs to the same shul
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('shul_id')
      .eq('id', user.id)
      .single();

    if (userError || !userData) {
      throw new Error('User not found');
    }

    if (userData.shul_id !== processorAccount.shul_id) {
      throw new Error('Unauthorized: User does not belong to this shul');
    }

    // Call the encryption function
    const { data: encryptResult, error: encryptError } = await supabase
      .rpc('encrypt_processor_credentials', {
        p_processor_account_id: processor_account_id,
        p_credentials: credentials
      });

    if (encryptError) {
      console.error('Encryption error:', encryptError);
      throw new Error('Failed to encrypt credentials: ' + encryptError.message);
    }

    if (!encryptResult) {
      throw new Error('Encryption failed');
    }

    console.log('Successfully encrypted and stored credentials');

    return new Response(
      JSON.stringify({ 
        success: true,
        message: 'Credentials securely stored'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('Error in add-processor-credentials:', error);
    const errorMessage = error instanceof Error ? error.message : 'Internal server error';
    return new Response(
      JSON.stringify({ 
        error: errorMessage
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
