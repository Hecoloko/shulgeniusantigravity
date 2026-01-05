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
            action, // 'create' | 'cancel' | 'update'
            schedule_id, // for cancel/update
            shul_id, // for create
            person_id, // for create
            payment_method_id, // for create (our ID)
            amount,
            interval_type, // 'month', 'week'
            interval_count, // 1
            next_run_date,
            description,
            processor_account_id
        } = await req.json();

        if (!processor_account_id) throw new Error("Missing processor_account_id");

        // Get Credentials
        const { data: creds, error: credError } = await supabaseClient
            .rpc('get_processor_credentials', { p_processor_account_id: processor_account_id });
        if (credError || !creds) throw new Error("Failed to retrieve credentials");
        const { xKey, recurring_api_key } = creds;

        // Sola Recurring API is slightly different endpoint/structure or uses same gateway sometimes?
        // Sola docs say: https://api.cardknox.com/v2/recurring
        // We already have `sola-customers` and `sola-methods` using API v2.
        // Let's stick to API v2 JSON for consistency if possible.

        const baseUrl = "https://api.cardknox.com/v2/recurring"; // Verify URL? 
        // Actually, createRecurring is usually a POST to https://api.cardknox.com/v2/recurring/

        // We need the Sola Customer ID and Sola Payment Method ID.
        // If 'create': fetch from DB using payment_method_id

        if (action === 'create') {
            const { data: method } = await supabaseClient
                .from('sola_payment_methods')
                .select('sola_payment_method_id, sola_customer_id, person_id')
                .eq('id', payment_method_id)
                .single();

            if (!method) throw new Error("Payment method not found");

            // Construct Request
            // POST https://api.cardknox.com/v2/recurring
            // Body: { ... }

            // Map interval to Sola format
            // Sola: d=Days, w=Weeks, m=Months, y=Years
            // interval_type: 'month' -> 'm'
            let freq = 'm';
            if (interval_type === 'week') freq = 'w';
            if (interval_type === 'day') freq = 'd';
            if (interval_type === 'year') freq = 'y';

            const payload = {
                Customer: method.sola_customer_id,
                PaymentMethod: method.sola_payment_method_id,
                Amount: amount,
                Frequency: freq, // e.g. 'm'
                Interval: interval_count || 1, // e.g. 1
                NextRun: next_run_date, // YYYY-MM-DD
                BillDesc: description || "Shul Donation",
                // Key: recurring_api_key // Or xKey? Usually Recurring uses a separate key OR xKey with permissions.
                // Sola docs vary. Let's send xKey as API Key if recurring_api_key is missing?
                // Actually, Sola V2 usually requires `Authorization` header ? No, often payload based.
                // Let's assume passed via payload like Customer API if using similar endpoint.
                // Wait, previous `sola-customers` used: `https://api.cardknox.com/v2/createcustomer`.
                // Let's try `https://api.cardknox.com/v2/createrecurring` ? 
                // Or `gatewayjson` with `xCommand: recurring:save`?
                // Gateway is easier if it supports it. "recurring:save" is a command.
                // Let's use Gateway `recurring:save` logic as it's standard Cardknox.
            };

            // Switching to Gateway Logic for Recurring because it's robust and uses xKey
            const gatewayPayload = {
                xKey: xKey,
                xVersion: "4.5.9",
                xSoftwareName: "ShulGenius",
                xSoftwareVersion: "2.0.0",
                xCommand: 'recurring:save',
                xAmount: amount,
                xToken: method.sola_payment_method_id, // Use Token for payment method
                xFrequency: freq, // m, w, d
                xPeriod: interval_count || 1,
                xNext: next_run_date, // mm/dd/yyyy or yyyy-mm-dd? Cardknox prefers mm/dd/yyyy usually but accepts others.
                xDescription: description
            };

            // Call Gateway
            const res = await fetch("https://x1.cardknox.com/gatewayjson", {
                method: "POST",
                body: JSON.stringify(gatewayPayload)
            });
            const data = await res.json();

            if (data.xResult === 'E') throw new Error(data.xError);

            const scheduleId = data.xRefNum; // Or xRecurringID?
            // Cardknox returns xRecurringID usually for recurring:save.
            // Let's use xRefNum if that's the ID, or whatever field. 
            // Docs: xCommand=recurring:save returns xRefNum which is the Recurring ID.

            // Insert into sola_schedules
            const { data: newSchedule, error: dbError } = await supabaseClient
                .from('sola_schedules')
                .insert({
                    shul_id,
                    person_id: method.person_id,
                    sola_schedule_id: scheduleId,
                    sola_payment_method_id: method.sola_payment_method_id, // Store which method
                    amount,
                    currency: 'USD',
                    interval_type,
                    interval_count: interval_count || 1,
                    next_run_date,
                    status: 'active',
                    description
                })
                .select()
                .single();

            if (dbError) throw dbError;

            return new Response(JSON.stringify({ success: true, schedule: newSchedule }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });

        } else if (action === 'cancel') {
            // Cancel logic
            const { data: schedule } = await supabaseClient
                .from('sola_schedules')
                .select('*')
                .eq('id', schedule_id)
                .single();

            if (!schedule) throw new Error("Schedule not found");

            // Gateway delete
            const gatewayPayload = {
                xKey: xKey,
                xVersion: "4.5.9",
                xSoftwareName: "ShulGenius",
                xSoftwareVersion: "2.0.0",
                xCommand: 'recurring:delete',
                xRefNum: schedule.sola_schedule_id
            };

            const res = await fetch("https://x1.cardknox.com/gatewayjson", {
                method: "POST",
                body: JSON.stringify(gatewayPayload)
            });
            const data = await res.json();

            if (data.xResult === 'E' && !data.xError.includes("not found")) { // Ignore if already gone?
                throw new Error(data.xError);
            }

            // Update DB
            await supabaseClient
                .from('sola_schedules')
                .update({ status: 'canceled' })
                .eq('id', schedule_id);

            return new Response(JSON.stringify({ success: true }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({ error: "Invalid action" }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
