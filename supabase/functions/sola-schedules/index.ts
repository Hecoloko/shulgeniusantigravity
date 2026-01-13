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
        const { xKey, recurring_api_key, xSoftwareName, xSoftwareVersion } = creds;

        const effectiveSoftwareName = xSoftwareName || "ShulGenius";
        const effectiveSoftwareVersion = xSoftwareVersion || "2.0.0";
        const effectiveRecurringKey = recurring_api_key || xKey;



        // 0. SECURITY: AUTHENTICATION & AUTHORIZATION
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) throw new Error("Missing Authorization Header");

        const { data: { user }, error: userError } = await supabaseClient.auth.getUser(authHeader.replace('Bearer ', ''));
        if (userError || !user) throw new Error("Unauthorized: Invalid Token");

        // Helper to check permission
        // Helper to check permission
        const checkPermission = async (targetPersonId: string, targetShulId: string) => {
            console.log(`Checking permission for Person: ${targetPersonId}, Shul: ${targetShulId}`);

            const { data: person, error: personError } = await supabaseClient
                .from('people')
                .select('shul_id') // Corrected column
                .eq('id', targetPersonId)
                .single();

            if (personError) {
                console.error("Person lookup error:", personError);
            }
            if (!person) {
                console.error("Person not found in DB for ID:", targetPersonId);
                throw new Error(`Person not found (ID: ${targetPersonId})`);
            }

            // Check Admin
            const { data: roles } = await supabaseClient
                .from('user_roles')
                .select('role')
                .eq('user_id', user.id)
                .eq('shul_id', targetShulId);

            const isAdmin = roles?.some(r => ['shul_admin', 'super_admin', 'platform_admin'].includes(r.role));
            if (isAdmin) return true;

            // Fails if not admin (since we can't link person to user_id directly yet)
            return false;
        };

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

            // Verify Permission
            const authorized = await checkPermission(method.person_id, shul_id);
            if (!authorized) throw new Error("Unauthorized: Permission denied");

            // Construct Request
            // POST https://api.cardknox.com/v2/recurring
            // Body: { ... }

            // Map interval to Sola format
            // Sola: d=Days, w=Weeks, m=Months, y=Years
            // interval_type: 'month' -> 'm'
            // Switching to V2 API for Recurring
            // https://api.cardknox.com/v2/CreateRecurring

            // Map interval to Sola format (V2 uses full words)
            // interval_type: 'month' | 'week' | 'day' | 'year'
            // We can just pass it directly if it matches 'month', 'week', 'day', 'year'

            // Format date to YYYY-MM-DD for V2
            // next_run_date comes as YYYY-MM-DD string or ISO? Assuming string from UI input type='date'
            const startDate = new Date(next_run_date).toISOString().split('T')[0];

            if (!effectiveRecurringKey) {
                console.error("Missing effectiveRecurringKey");
                throw new Error("Configuration Error: No Recurring API Key found.");
            }

            // V2 Payload
            const recurringPayload = {
                SoftwareName: effectiveSoftwareName,
                SoftwareVersion: effectiveSoftwareVersion,
                CustomerId: method.sola_customer_id,
                PaymentMethodId: method.sola_payment_method_id,
                Amount: amount,
                IntervalType: interval_type, // 'month', 'week', 'day', 'year'
                IntervalCount: interval_count || 1,
                StartDate: startDate, // YYYY-MM-DD
                Description: description || "Shul Donation"
            };

            console.log("CreateSchedule Payload:", JSON.stringify(recurringPayload));

            const apiRes = await fetch("https://api.cardknox.com/v2/CreateSchedule", {
                method: "POST",
                headers: {
                    "Authorization": effectiveRecurringKey, // Key goes in Auth header for V2
                    "X-Recurring-Api-Version": "2.1",
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(recurringPayload)
            });

            const rawText = await apiRes.text();
            console.log(`CreateSchedule Status: ${apiRes.status}`);
            console.log(`CreateSchedule Raw Body: ${rawText}`);

            let apiData;
            try {
                apiData = rawText ? JSON.parse(rawText) : {};
            } catch (e) {
                // If parsing fails, use the raw text in the error
                throw new Error(`Cardknox API Error (Status ${apiRes.status}): Raw response not JSON: ${rawText.substring(0, 200)}`);
            }

            // Log response for debugging
            console.log("CreateSchedule Response Data:", JSON.stringify(apiData));

            if (apiRes.status >= 400) {
                throw new Error(`API Error ${apiRes.status}. KeyPresent: ${!!effectiveRecurringKey}. Payload: ${JSON.stringify(recurringPayload)}. Response: ${rawText}`);
            }

            if (apiData.Result === 'Error' || apiData.Error) {
                const errorDetails = apiData.ErrorMessage || apiData.Error || JSON.stringify(apiData);
                throw new Error("CreateRecurring Failed: " + errorDetails);
            }

            const scheduleId = apiData.RecurringId || apiData.RecurringID || apiData.ScheduleId;
            // V2 returns RecurringId usually. Check for others.

            if (!scheduleId) {
                console.error("Missing RecurringId. Response:", JSON.stringify(apiData));
                throw new Error(`No RecurringId returned. Keys: ${Object.keys(apiData).join(", ")}. Data: ${JSON.stringify(apiData)}`);
            }

            // Insert into sola_schedules
            const { data: newSchedule, error: dbError } = await supabaseClient
                .from('sola_schedules')
                .insert({
                    shul_id,
                    person_id: method.person_id,
                    sola_schedule_id: scheduleId,
                    sola_payment_method_id: method.sola_payment_method_id, // Use Sola ID (Text), not UUID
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

            // Verify Permission
            const authorized = await checkPermission(schedule.person_id, schedule.shul_id);
            if (!authorized) throw new Error("Unauthorized: Permission denied");

            // Gateway delete
            const gatewayPayload = {
                xKey: xKey,
                xVersion: "4.5.9",
                xSoftwareName: effectiveSoftwareName,
                xSoftwareVersion: effectiveSoftwareVersion,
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
        console.error("sola-schedules error:", error);
        return new Response(JSON.stringify({
            error: error.message,
            details: error.toString(),
            stack: error.stack
        }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
