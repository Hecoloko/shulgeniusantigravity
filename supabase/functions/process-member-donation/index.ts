import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.8.0";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        const {
            shul_id,
            person_id,
            amount,
            campaign_id,
            payment_method_id,
            processor_account_id
        } = await req.json();

        if (!shul_id || !person_id || !amount || !payment_method_id || !processor_account_id) {
            throw new Error("Missing required fields");
        }

        // 1. Create Payment Intent
        const { data: intent, error: intentError } = await supabaseClient
            .from('payment_intents')
            .insert({
                shul_id,
                person_id,
                kind: 'donation',
                campaign_id: campaign_id || null,
                amount,
                currency: 'USD',
                payment_method_id,
                status: 'created', // Start as created
                provider: 'sola'
            })
            .select()
            .single();

        if (intentError) throw intentError;

        // 2. Call sola-charge
        // leveraging the existing sola-charge function logic via fetch or direct invoke?
        // Direct invoke is better.
        const { data: chargeData, error: chargeError } = await supabaseClient.functions.invoke('sola-charge', {
            body: {
                intent_id: intent.id,
                processor_account_id
            }
        });

        if (chargeError) throw chargeError;
        if (!chargeData.success) throw new Error(chargeData.error || "Charge failed");

        // 3. (Optional) Send Receipt Email 
        // This could also be a trigger on successful update of payment_intents, 
        // or called here explicitly. For MVP/Adv Plan, we can skip or assume existing flow handles it.
        // Ideally, we replicate process-public-donation's receipt logic.
        // But let's stick to core charge first.

        return new Response(JSON.stringify({ success: true, intent_id: intent.id }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
