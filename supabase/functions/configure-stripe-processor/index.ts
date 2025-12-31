
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders });
    }

    try {
        const { stripe_secret_key, webhook_url } = await req.json();

        if (!stripe_secret_key || !webhook_url) {
            throw new Error("Missing stripe_secret_key or webhook_url");
        }

        const stripe = new Stripe(stripe_secret_key, {
            apiVersion: '2023-10-16',
            httpClient: Stripe.createFetchHttpClient(),
        });

        // Check if a webhook for this URL already exists to avoid duplicates
        const existingWebhooks = await stripe.webhookEndpoints.list({ limit: 10 });
        let webhookEndpoint = existingWebhooks.data.find(w => w.url === webhook_url);

        if (webhookEndpoint) {
            console.log("Webhook already exists:", webhookEndpoint.id);
            // If it exists but doesn't have the right events, we might update it, 
            // but for now let's just return the current secret if we can? 
            // Stripe API doesn't return the secret for existing endpoints usually, only on creation.
            // So if we don't have it, we might need to recreate it.
            // However, re-creating it is safer to ensure we have the secret.

            // Actually, we can't retrieve the secret of an existing webhook.
            // So we MUST delete specific existing one and create new, OR create a new one.
            // Let's delete the old one matching our URL to keep it clean.
            await stripe.webhookEndpoints.del(webhookEndpoint.id);
        }

        // Create new Webhook Endpoint
        const newWebhook = await stripe.webhookEndpoints.create({
            url: webhook_url,
            enabled_events: [
                'checkout.session.completed',
                'invoice.payment_succeeded',
                'invoice.payment_failed',
                'customer.subscription.created',
                'customer.subscription.deleted'
            ],
            description: 'ShulGenius Auto-Configured Webhook',
        });

        return new Response(
            JSON.stringify({
                success: true,
                webhook_id: newWebhook.id,
                webhook_secret: newWebhook.secret
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );

    } catch (error: any) {
        console.error("Error configuring stripe:", error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }
});
