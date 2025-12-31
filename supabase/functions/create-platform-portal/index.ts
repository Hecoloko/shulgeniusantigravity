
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

        // Get the User's Shul and Stripe Customer ID
        const { data: userData } = await supabaseClient
            .from('users')
            .select('shul_id')
            .eq('id', user.id)
            .single()

        if (!userData?.shul_id) throw new Error('No shul found')

        const { data: shulData } = await supabaseClient
            .from('shuls')
            .select('stripe_customer_id')
            .eq('id', userData.shul_id)
            .single()

        const customerId = shulData?.stripe_customer_id

        if (!customerId) {
            throw new Error('No billing account found')
        }

        // Create Portal Session
        const session = await stripe.billingPortal.sessions.create({
            customer: customerId,
            return_url: returnUrl,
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
