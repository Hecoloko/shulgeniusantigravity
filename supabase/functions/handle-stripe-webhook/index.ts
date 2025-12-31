
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import Stripe from "https://esm.sh/stripe@14.21.0";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, stripe-signature',
};

serve(async (req) => {
    // Handle CORS preflight requests
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders });
    }

    try {
        const signature = req.headers.get('stripe-signature');
        if (!signature) {
            throw new Error('No Stripe signature found');
        }

        const body = await req.text();
        let event;

        // We need to parse the body to find the processor_account_id in metadata
        // BEFORE we can verify the signature (because we need the specific secret for that account)
        const rawData = JSON.parse(body);

        // Check if this is a connect webhook or standard
        // For Checkout Session Completed, metadata is in data.object.metadata
        const metadata = rawData?.data?.object?.metadata;
        const processorAccountId = metadata?.processor_account_id;

        if (!processorAccountId) {
            console.warn("No processor_account_id in metadata. Cannot identify credential.");
            // If we can't identify the account, we can't verify signature or process it.
            // But maybe it's a different event type?
            // For now, we only care about events WITH this ID.
            return new Response("Ignored: Missing processor context", { status: 200 });
        }

        // Initialize Supabase Admin Client
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const supabase = createClient(supabaseUrl, supabaseKey);

        // Fetch Creds
        const { data: credentials, error: credError } = await supabase.rpc(
            "decrypt_processor_credentials",
            { p_processor_account_id: processorAccountId }
        );

        if (credError || !credentials || !credentials.stripe_webhook_secret) {
            console.error("Failed to retrieve webhook secret for account:", processorAccountId);
            throw new Error("Webhook secret not configured for this account");
        }

        const webhookSecret = credentials.stripe_webhook_secret;

        // Verify Signature
        const stripe = new Stripe(credentials.stripe_secret_key || '', {
            apiVersion: '2023-10-16',
            httpClient: Stripe.createFetchHttpClient(),
        });

        try {
            event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
        } catch (err: any) {
            console.error(`Webhook signature verification failed: ${err.message}`);
            return new Response(`Webhook Error: ${err.message}`, { status: 400 });
        }

        // Process Event
        if (event.type === 'checkout.session.completed') {
            const session = event.data.object;
            const invoiceId = session.metadata?.invoice_id;
            const shulId = session.metadata?.shul_id;
            const amountTotal = session.amount_total ? session.amount_total / 100 : 0; // Convert cents to dollars
            const personId = session.metadata?.person_id;
            const campaignId = session.metadata?.campaign_id;

            console.log(`Processing successful donation for Invoice ${invoiceId}, Amount: $${amountTotal}`);

            // 1. Update Invoice
            if (invoiceId) {
                const { error: invoiceError } = await supabase
                    .from('invoices')
                    .update({
                        status: 'paid',
                        amount_paid: amountTotal
                    })
                    .eq('id', invoiceId);

                if (invoiceError) console.error("Error updating invoice:", invoiceError);
            }

            // 2. Create Payment Record (for "Funds Raised" display)
            if (shulId && campaignId && personId) {
                const { error: paymentError } = await supabase
                    .from('payments')
                    .insert({
                        shul_id: shulId,
                        person_id: personId,
                        campaign_id: campaignId,
                        amount: amountTotal,
                        currency: session.currency || 'usd',
                        payment_method: 'credit_card',
                        status: 'completed',
                        processor_transaction_id: session.id,
                        payment_date: new Date().toISOString()
                    });

                if (paymentError) console.error("Error creating payment record:", paymentError);
            }
        }

        // Handle Recurring Payments (Invoice Paid)
        if (event.type === 'invoice.payment_succeeded') {
            const invoice = event.data.object;
            // For recurring payments, metadata usually comes from the Subscription
            const shulId = invoice.metadata?.shul_id || invoice.subscription_details?.metadata?.shul_id;
            const campaignId = invoice.metadata?.campaign_id;
            const personId = invoice.metadata?.person_id;
            const amountPaid = invoice.amount_paid ? invoice.amount_paid / 100 : 0;

            console.log(`Processing recurring payment of $${amountPaid}`);

            if (shulId && campaignId && personId) {
                // Create a new Payment record for this recurring instance
                const { error: paymentError } = await supabase
                    .from('payments')
                    .insert({
                        shul_id: shulId,
                        person_id: personId,
                        campaign_id: campaignId,
                        amount: amountPaid,
                        currency: invoice.currency || 'usd',
                        payment_method: 'credit_card',
                        status: 'completed',
                        processor_transaction_id: invoice.payment_intent || invoice.id,
                        payment_date: new Date().toISOString(),
                        notes: 'Recurring Donation'
                    });

                if (paymentError) console.error("Error creating recurring payment record:", paymentError);
            }
        }

        return new Response(JSON.stringify({ received: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
        });

    } catch (err: any) {
        console.error(err);
        return new Response(
            JSON.stringify({ error: err.message }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
        );
    }
});
