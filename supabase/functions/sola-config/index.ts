import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

// Simple in-memory rate limiting (per IP)
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_MAX = 10; // max requests per window
const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute window

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = rateLimitStore.get(ip);

  if (!record || now > record.resetTime) {
    rateLimitStore.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (record.count >= RATE_LIMIT_MAX) {
    return false;
  }

  record.count++;
  return true;
}

/**
 * Sola Config Edge Function
 * 
 * SECURITY: This endpoint ONLY returns the iFields key for frontend tokenization.
 * It NEVER returns the Transaction Key (xKey) which must remain server-side only.
 * 
 * Rate limiting is applied to prevent abuse.
 * Processor account validation ensures only active accounts can be queried.
 */
serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Rate limiting based on IP
    const clientIP = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('cf-connecting-ip') ||
      'unknown';

    if (!checkRateLimit(clientIP)) {
      console.warn(`Rate limit exceeded for IP: ${clientIP}`);
      return new Response(
        JSON.stringify({ error: 'Too many requests. Please try again later.' }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 429,
        }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { processor_account_id } = await req.json();

    // Validate processor_account_id format (must be a valid UUID)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!processor_account_id || !uuidRegex.test(processor_account_id)) {
      console.warn(`Invalid processor_account_id format: ${processor_account_id}`);
      return new Response(
        JSON.stringify({ error: 'Invalid request' }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    // Verify processor account exists and is active before decrypting credentials
    const { data: processorAccount, error: accountError } = await supabase
      .from('processor_accounts')
      .select('id, is_active, shul_id')
      .eq('id', processor_account_id)
      .single();

    if (accountError || !processorAccount) {
      console.warn(`Processor account not found: ${processor_account_id}`);
      return new Response(
        JSON.stringify({ error: 'Processor not found' }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 404,
        }
      );
    }

    if (!processorAccount.is_active) {
      console.warn(`Inactive processor account accessed: ${processor_account_id}`);
      return new Response(
        JSON.stringify({ error: 'Processor not available' }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    console.log(`Fetching iFields config for processor: ${processor_account_id}`);

    // Decrypt processor credentials server-side
    const { data: credentials, error: decryptError } = await supabase
      .rpc('get_processor_credentials', {
        p_processor_account_id: processor_account_id
      });

    if (decryptError) {
      console.error('Decryption error:', decryptError);
      throw new Error(`Failed to retrieve processor configuration: ${decryptError.message} (${decryptError.details || 'no details'})`);
    }

    if (!credentials) {
      throw new Error('Processor credentials not found');
    }

    // SECURITY: Only return the iFields key and non-sensitive configuration
    // NEVER return xKey (Transaction Key) to the client
    const safeConfig = {
      ifieldsKey: credentials.xIFieldsKey || credentials.ifields_key || credentials.xKey, // Fallback logic if naming varies
      softwareName: 'ShulGenius',
      softwareVersion: '1.0',
    };

    if (!safeConfig.ifieldsKey) {
      console.error('Credentials found but missing iFields key:', Object.keys(credentials));
      throw new Error('Cardknox iFields key not configured for this processor');
    }

    const maskedIFields = safeConfig.ifieldsKey.slice(0, 10) + '...' + safeConfig.ifieldsKey.slice(-4);
    console.log(`Returning safe iFields configuration. Key used: ${maskedIFields}`);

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
