import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/**
 * Sola Config Edge Function
 * 
 * SECURITY: This endpoint ONLY returns the iFields key for frontend tokenization.
 * It NEVER returns the Transaction Key (xKey) which must remain server-side only.
 * 
 * This is safe to call without authentication for public donation pages.
 */
serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { processor_account_id } = await req.json();

    if (!processor_account_id) {
      throw new Error('Missing processor_account_id');
    }

    console.log(`Fetching iFields config for processor: ${processor_account_id}`);

    // Decrypt processor credentials server-side
    const { data: credentials, error: decryptError } = await supabase
      .rpc('decrypt_processor_credentials', {
        p_processor_account_id: processor_account_id
      });

    if (decryptError) {
      console.error('Decryption error:', decryptError);
      throw new Error('Failed to retrieve processor configuration');
    }

    if (!credentials) {
      throw new Error('Processor credentials not found');
    }

    // SECURITY: Only return the iFields key and non-sensitive configuration
    // NEVER return xKey (Transaction Key) to the client
    const safeConfig = {
      ifieldsKey: credentials.xIFieldsKey || null,
      softwareName: credentials.xSoftwareName || 'ShulGenius',
      softwareVersion: credentials.xSoftwareVersion || '1.0',
    };

    if (!safeConfig.ifieldsKey) {
      throw new Error('Cardknox iFields key not configured for this processor');
    }

    console.log('Returning safe iFields configuration (xKey withheld)');

    return new Response(
      JSON.stringify(safeConfig),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('Error in sola-config:', error);
    const errorMessage = error instanceof Error ? error.message : 'Configuration fetch failed';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
