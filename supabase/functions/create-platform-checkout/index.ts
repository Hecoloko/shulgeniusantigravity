
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@12.18.0'



const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    const stripeKey = Deno.env.get('PLATFORM_STRIPE_SECRET_KEY');
    if (!stripeKey) {
        console.error('Missing PLATFORM_STRIPE_SECRET_KEY');
        return new Response(
            JSON.stringify({ error: 'Server configuration error: Missing Stripe configuration' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
        );
    }

    const stripe = new Stripe(stripeKey, {
        apiVersion: '2023-10-16',
    });


    try {
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_ANON_KEY') ?? '',
            { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
        )

        const {
            data: { user },
        } = await supabaseClient.auth.getUser()

        if (!user) {
            throw new Error('Unauthorized')
        }

        const { returnUrl } = await req.json()

        // Get the User's Shul
        const { data: userData } = await supabaseClient
            .from('users')
            .select('shul_id')
            .eq('id', user.id)
            .single()

        if (!userData?.shul_id) throw new Error('No shul found')

        const shulId = userData.shul_id

        // Check if customer already exists
        const { data: shulData } = await supabaseClient
            .from('shuls')
            .select('stripe_customer_id, email, name')
            .eq('id', shulId)
            .single()

        let customerId = shulData?.stripe_customer_id

        if (!customerId) {
            // Create new customer
            const customer = await stripe.customers.create({
                email: user.email,
                name: shulData?.name ?? 'ShulGenius Customer',
                metadata: {
                    shul_id: shulId
                }
            })
            customerId = customer.id

            // Save it
            await supabaseClient
                .from('shuls')
                .update({ stripe_customer_id: customerId })
                .eq('id', shulId)
        }

        // Create Checkout Session
        const priceId = Deno.env.get('PLATFORM_STRIPE_PRICE_ID');

        if (!priceId) {
            console.error('Missing PLATFORM_STRIPE_PRICE_ID');
            throw new Error('Server configuration error: Missing Price ID');
        }

        const session = await stripe.checkout.sessions.create({
            customer: customerId,
            line_items: [
                {
                    price: priceId,
                    quantity: 1,
                },
            ],
            mode: 'subscription',
            success_url: `${returnUrl}?success=true`,
            cancel_url: `${returnUrl}?canceled=true`,
            subscription_data: {
                metadata: {
                    shul_id: shulId
                }
            }
        })

        return new Response(
            JSON.stringify({ url: session.url }),
            {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200,
            }
        )
    } catch (error) {
        return new Response(
            JSON.stringify({ error: error.message }),
            {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 400,
            }
        )
    }
})
