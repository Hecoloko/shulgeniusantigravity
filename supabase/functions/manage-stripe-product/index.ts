import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@12.18.0";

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
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const supabase = createClient(supabaseUrl, supabaseServiceKey);

        // Verify user
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) throw new Error('No authorization header');
        const token = authHeader.replace('Bearer ', '');
        const { data: { user }, error: authError } = await supabase.auth.getUser(token);

        if (authError || !user) throw new Error('Unauthorized');

        // Get request body
        const { name, description, unit_amount, item_id } = await req.json();

        if (!name || !unit_amount) throw new Error('Missing required fields: name, unit_amount');

        // Get User's Shul ID
        const { data: userData } = await supabase
            .from('users')
            .select('shul_id')
            .eq('id', user.id)
            .single();

        if (!userData?.shul_id) throw new Error('User not associated with a shul');

        // Fetch Active Stripe Processor
        const { data: processorAccount } = await supabase
            .from('processor_accounts')
            .select('id')
            .eq('shul_id', userData.shul_id)
            .eq('is_active', true)
            .eq('processor_id', (await supabase.from('payment_processors').select('id').eq('processor_type', 'stripe').single()).data?.id)
            .limit(1)
            .single();

        if (!processorAccount) {
            throw new Error('No active Stripe processor found. Please configure Stripe in Settings.');
        }

        // Decrypt Credentials
        const { data: credentials, error: decryptError } = await supabase
            .rpc('decrypt_processor_credentials', {
                p_processor_account_id: processorAccount.id
            });

        if (decryptError || !credentials || !credentials.api_key) {
            throw new Error('Failed to retrieve Stripe credentials');
        }

        // Initialize Stripe
        const stripe = new Stripe(credentials.api_key, {
            apiVersion: '2023-10-16',
            httpClient: Stripe.createFetchHttpClient(),
        });

        console.log(`Creating product for item: ${name} ($${unit_amount})`);

        // Create Product
        const product = await stripe.products.create({
            name: name,
            description: description || undefined,
            metadata: {
                shul_id: userData.shul_id,
                item_id: item_id || 'new_item'
            }
        });

        // Create Price
        const price = await stripe.prices.create({
            product: product.id,
            unit_amount: Math.round(unit_amount * 100), // Convert to cents
            currency: 'usd',
        });

        console.log('Stripe Product Created:', product.id, 'Price:', price.id);

        return new Response(
            JSON.stringify({
                success: true,
                stripe_product_id: product.id,
                stripe_price_id: price.id
            }),
            {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200,
            }
        );

    } catch (error) {
        console.error('Error syncing with Stripe:', error);
        return new Response(
            JSON.stringify({ error: error.message }),
            {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 400,
            }
        );
    }
});
