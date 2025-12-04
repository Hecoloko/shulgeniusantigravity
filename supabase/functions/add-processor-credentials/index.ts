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

    // ✅ CRITICAL: Trim all credential values to remove whitespace
    const trimmedCredentials: Record<string, string> = {};
    for (const [key, value] of Object.entries(credentials)) {
      trimmedCredentials[key] = typeof value === 'string' ? value.trim() : String(value);
    }

    console.log('Adding encrypted credentials for processor:', processor_account_id);
    console.log('Credentials keys:', Object.keys(trimmedCredentials));

    // Validate that user has permission to update this processor account
    const { data: processorAccount, error: fetchError } = await supabase
      .from('processor_accounts')
      .select('shul_id')
      .eq('id', processor_account_id)
      .single();

    if (fetchError || !processorAccount) {
      console.error('Processor account fetch error:', fetchError);
      throw new Error('Processor account not found');
    }

    // Verify user belongs to the same shul
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('shul_id')
      .eq('id', user.id)
      .single();

    if (userError || !userData) {
      console.error('User fetch error:', userError);
      throw new Error('User not found');
    }

    if (userData.shul_id !== processorAccount.shul_id) {
      throw new Error('Unauthorized: User does not belong to this shul');
    }

    console.log('Authorization verified, calling encryption function...');

    // Call the encryption function with trimmed credentials
    const { data: encryptResult, error: encryptError } = await supabase
      .rpc('encrypt_processor_credentials', {
        p_processor_account_id: processor_account_id,
        p_credentials: trimmedCredentials
      });

    console.log('Encryption RPC result:', { encryptResult, encryptError });

    if (encryptError) {
      console.error('Encryption RPC error:', encryptError);
      throw new Error('Failed to encrypt credentials: ' + encryptError.message);
    }

    if (encryptResult !== true) {
      console.error('Encryption returned false - checking pgsodium availability...');
      
      // Try to get more info by checking if key was created
      const { data: keyCheck, error: keyError } = await supabase
        .from('processor_accounts')
        .select('key_id, encrypted_credentials, nonce')
        .eq('id', processor_account_id)
        .single();
      
      console.log('Processor account state after encryption attempt:', keyCheck);
      if (keyError) console.error('Key check error:', keyError);
      
      throw new Error('Encryption failed - pgsodium may not be available or configured correctly');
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
