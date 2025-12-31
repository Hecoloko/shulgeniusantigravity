
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@12.18.0'

const stripe = new Stripe(Deno.env.get('PLATFORM_STRIPE_SECRET_KEY') ?? '', {
    apiVersion: '2023-10-16',
})
const endpointSecret = Deno.env.get('PLATFORM_STRIPE_WEBHOOK_SECRET')

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    const signature = req.headers.get('stripe-signature')

    try {
        if (!signature || !endpointSecret) {
            throw new Error("Missing signature or secret")
        }

        const body = await req.text()
        let event
        try {
            event = stripe.webhooks.constructEvent(body, signature, endpointSecret)
        } catch (err) {
            console.error(`⚠️  Webhook signature verification failed.`, err.message)
            return new Response(err.message, { status: 400 })
        }

        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        switch (event.type) {
            case 'checkout.session.completed': {
                const session = event.data.object
                const shulId = session.metadata?.shul_id
                const customerId = session.customer
                const subscriptionId = session.subscription

                if (shulId) {
                    await supabaseClient
                        .from('shuls')
                        .update({
                            stripe_customer_id: customerId,
                            stripe_subscription_id: subscriptionId,
                            subscription_status: 'active',
                            // Clear trial end if they subscribed? Or keep it? Usually better to null it or keep as record.
                            // Let's rely on status.
                        })
                        .eq('id', shulId)
                }
                break
            }
            case 'customer.subscription.updated':
            case 'customer.subscription.deleted': {
                const subscription = event.data.object
                const status = subscription.status
                const customerId = subscription.customer

                // Update shul status based on subscription status
                // status can be: active, past_due, unpaid, canceled, incomplete, incomplete_expired, trialing, paused

                await supabaseClient
                    .from('shuls')
                    .update({ subscription_status: status })
                    .eq('stripe_customer_id', customerId)

                break
            }
            // Add other event types as needed
        }

        return new Response(JSON.stringify({ received: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        })
    } catch (error) {
        console.error(error)
        return new Response(
            JSON.stringify({ error: error.message }),
            {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 400,
            }
        )
    }
})
