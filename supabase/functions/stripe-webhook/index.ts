import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.21.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const signature = req.headers.get('stripe-signature');

  if (!signature) {
    console.error("Missing Stripe signature");
    return new Response('Missing signature', { status: 400 });
  }

  try {
    const body = await req.text();
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Parse the event first to get processor_account_id
    let bodyJson;
    try {
      bodyJson = JSON.parse(body);
    } catch (e) {
      console.error("Failed to parse body JSON", e);
      return new Response('Invalid JSON', { status: 400 });
    }

    const session = bodyJson.data?.object;
    const { invoice_id, person_id, shul_id, processor_account_id, campaign_id } = session?.metadata || {};

    console.log(`Processing Webhook for Shul: ${shul_id}, Invoice: ${invoice_id}`);

    // Validate Shul ID for logging
    if (!shul_id) {
      console.error("Missing shul_id in metadata");
      // Can't log to activity_logs easily without shul_id (it's non-nullable usually).
      // We'll rely on console for this specific edge case.
    }

    const logError = async (message: string, details: any) => {
      console.error(message, details);
      if (shul_id) {
        await supabase.from('activity_logs').insert({
          shul_id: shul_id,
          type: 'webhook_error',
          status: 'error',
          subject: 'Stripe Webhook Failed',
          message: message,
          metadata: { details, invoice_id, processor_account_id },
          created_at: new Date().toISOString()
        });
      }
    };

    if (!processor_account_id) {
      await logError("Missing processor_account_id in metadata", {});
      return new Response('Missing processor account ID', { status: 400 });
    }

    // Fetch processor credentials using RPC
    const { data: credentials, error: credError } = await supabase.rpc(
      'decrypt_processor_credentials',
      { p_processor_account_id: processor_account_id }
    );

    if (credError) {
      await logError(`RPC Error fetching credentials: ${credError.message}`, credError);
      return new Response(`RPC Error: ${credError.message}`, { status: 400 });
    }

    if (!credentials || !credentials.stripe_secret_key || !credentials.stripe_webhook_secret) {
      await logError("Invalid/Empty credentials returned for ID", { processor_account_id });
      return new Response('Invalid processor credentials', { status: 400 });
    }

    console.log("Credentials loaded. Verifying signature...");

    // Initialize Stripe
    const stripe = new Stripe(credentials.stripe_secret_key, {
      apiVersion: '2023-10-16',
      httpClient: Stripe.createFetchHttpClient(),
    });

    // Verify webhook signature
    let event;
    try {
      event = stripe.webhooks.constructEvent(body, signature, credentials.stripe_webhook_secret);
    } catch (err: any) {
      await logError(`Webhook signature verification failed: ${err.message}`, {
        secret_last_4: credentials.stripe_webhook_secret?.slice(-4)
      });
      return new Response(`Webhook Error: ${err.message}`, { status: 400 });
    }

    console.log("Event Verified:", event.type);

    if (event.type === 'checkout.session.completed') {
      const sessionData = event.data.object as Stripe.Checkout.Session;

      // Create payment record
      // Use RPC for standardized logic
      const { data: paymentResult, error: paymentError } = await supabase.rpc('process_payment', {
        p_shul_id: shul_id,
        p_person_id: person_id,
        p_invoice_id: invoice_id,
        p_amount: sessionData.amount_total! / 100,
        p_payment_method: 'credit_card',
        p_payment_date: new Date().toISOString().split('T')[0],
        p_reference_number: sessionData.payment_intent as string,
        p_notes: null,
        p_processor_account_id: processor_account_id,
        p_processor_transaction_id: sessionData.payment_intent as string,
        p_metadata: {
          stripe_session_id: sessionData.id,
          source: 'stripe_webhook',
          legacy_campaign_id: campaign_id
        }
      });

      if (paymentError) {
        await logError("Payment RPC error", paymentError);
        throw new Error("Failed to process payment application");
      }

      const payment = { id: paymentResult.payment_id, amount: sessionData.amount_total! / 100 };

      // Log Success
      if (shul_id) {
        await supabase.from('activity_logs').insert({
          shul_id: shul_id,
          type: 'webhook_success',
          status: 'success',
          subject: 'Stripe Payment Processed',
          message: `Payment ${payment.id} created for ${payment.amount}`,
          metadata: { payment_id: payment.id, invoice_id },
          created_at: new Date().toISOString()
        });
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error: any) {
    console.error("General Webhook Error:", error);
    // Logging here is pointless if shul_id unknown, but we try in try/catch scope? 
    // Usually handled by logError above if caught, but this is top-level catch.
    return new Response(
      JSON.stringify({ error: error.message || 'Unknown error' }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    );
  }
});
