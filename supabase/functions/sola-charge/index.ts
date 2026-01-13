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

        const { intent_id, processor_account_id } = await req.json();

        if (!intent_id || !processor_account_id) throw new Error("Missing intent_id or processor_account_id");

        // 1. Get Intent
        const { data: intent } = await supabaseClient
            .from('payment_intents')
            .select(`
                *,
                method:payment_method_id (
                    sola_payment_method_id,
                    type
                )
            `)
            .eq('id', intent_id)
            .single();

        if (!intent) throw new Error("Intent not found");
        // if (intent.status === 'succeeded') throw new Error("Intent already succeeded"); 

        // 2. Credentials
        const { data: creds, error: credError } = await supabaseClient
            .rpc('get_processor_credentials', { p_processor_account_id: processor_account_id });
        if (credError || !creds) throw new Error("Failed to retrieve credentials");
        const { xKey } = creds;

        // 3. Charge Logic
        const methodType = intent.method?.type;
        const command = methodType === 'ach' ? 'check:sale' : 'cc:sale';

        const payload = {
            xKey: xKey,
            xVersion: "4.5.9",
            xSoftwareName: "ShulGenius",
            xSoftwareVersion: "2.0.0",
            xCommand: command,
            xAmount: intent.amount.toFixed(2),
            xCardNum: intent.method?.sola_payment_method_id,
            xCustom01: intent.shul_id,
            xCustom02: intent.id,
            xInvoice: intent.id
        };

        const res = await fetch("https://x1.cardknox.com/gatewayjson", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const data = await res.json();

        // 4. Update Intent Status
        let newStatus = 'failed';
        let failureMsg = data.xError;
        let providerRef = data.xRefNum;

        if (data.xResult === 'A') { // Approved
            newStatus = 'succeeded';
            failureMsg = null;
        } else {
            newStatus = 'failed';
            // 'D' = Declined, 'E' = Error
        }

        if (newStatus === 'succeeded') {
            await supabaseClient
                .from('payments')
                .insert({
                    shul_id: intent.shul_id,
                    person_id: intent.person_id,
                    amount: intent.amount,
                    payment_method: methodType === 'ach' ? 'ach' : 'credit_card',
                    status: 'completed',
                    date: new Date().toISOString(),
                    external_id: providerRef,
                    notes: `Sola Transaction: ${providerRef}`
                });
        }

        await supabaseClient
            .from('payment_intents')
            .update({
                status: newStatus,
                provider_ref: providerRef,
                failure_message: failureMsg,
                metadata: { ...intent.metadata, gateway_response: data, payment_recorded: newStatus === 'succeeded' }
            })
            .eq('id', intent_id);

        return new Response(JSON.stringify({
            success: newStatus === 'succeeded',
            status: newStatus,
            ref: providerRef,
            error: failureMsg
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
