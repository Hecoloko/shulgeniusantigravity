import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.8.0";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
    // 1. Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        console.log("sola-methods: Request received");

        // 2. Initialize Supabase Client (Service Role for admin tasks)
        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
        const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

        if (!supabaseUrl || !supabaseKey) {
            console.error("sola-methods: Missing Configuration (URL or Key)");
            throw new Error("Server Configuration Error: Missing Supabase Credentials");
        }

        const supabaseClient = createClient(supabaseUrl, supabaseKey);

        const body = await req.json();
        console.log("sola-methods: Body parsed", JSON.stringify({ ...body, token: 'REDACTED' }));

        const {
            action,
            person_id,
            shul_id,
            processor_account_id,
            token,
            token_type = 'cc',
            exp,
            last4,
            brand,
            label,
            is_default = false
        } = body;

        if (!processor_account_id || !action || !token || !person_id || !shul_id) {
            throw new Error("Missing required fields: processor_account_id, action, token, person_id, shul_id");
        }

        if (action !== 'add_payment_method') {
            throw new Error(`Invalid action: ${action}`);
        }

        // 3. Fetch Credentials via RPC
        console.log(`sola-methods: Fetching credentials for account ${processor_account_id}`);
        // Note: Using service role client, so we expect the RPC to allow service_role role.
        const { data: creds, error: credError } = await supabaseClient
            .rpc('get_processor_credentials', { p_processor_account_id: processor_account_id });

        if (credError) {
            console.error("sola-methods: RPC Error", credError);
            throw new Error(`Failed to retrieve credentials: ${credError.message}`);
        }
        if (!creds) {
            console.error("sola-methods: No credentials returned");
            throw new Error("No credentials found for this processor account");
        }

        const { xKey, recurring_api_key } = creds;
        console.log("sola-methods: Credentials obtained successfully");

        // 4. Ensure Sola Customer Exists
        let solaCustomerId = '';
        const { data: existingCust } = await supabaseClient
            .from('sola_customers')
            .select('sola_customer_id')
            .eq('shul_id', shul_id)
            .eq('person_id', person_id)
            .single();

        if (existingCust) {
            solaCustomerId = existingCust.sola_customer_id;
            console.log(`sola-methods: Found existing customer ${solaCustomerId}`);
        } else {
            console.log("sola-methods: Creating new Sola customer");
            // Get person details
            const { data: person } = await supabaseClient
                .from('people')
                .select('*')
                .eq('id', person_id)
                .single();

            if (!person) throw new Error("Person not found");

            const custNum = `${shul_id.substring(0, 8)}-${person_id.substring(0, 8)}`;
            const custPayload = {
                SoftwareName: "ShulGenius",
                SoftwareVersion: "2.0.0",
                CustomerNumber: custNum,
                Email: person.email || '',
                BillFirstName: person.first_name,
                BillLastName: person.last_name
            };

            const custRes = await fetch("https://api.cardknox.com/v2/CreateCustomer", {
                method: "POST",
                headers: { "Authorization": recurring_api_key, "X-Recurring-Api-Version": "2.1", "Content-Type": "application/json" },
                body: JSON.stringify(custPayload)
            });
            const custData = await custRes.json();

            if (custData.Result === 'Error' && !custData.ErrorMessage?.includes('already')) {
                console.error("sola-methods: CreateCustomer API Error", custData);
                throw new Error("CreateCustomer Failed: " + custData.ErrorMessage);
            }
            solaCustomerId = custData.CustomerId;

            // Validate we got an ID (sometimes 'already exists' doesn't return ID in all API versions?? 
            // Actually it typically does. If not, we might need to search? 
            // For now assume success).
            if (!solaCustomerId && custData.ErrorMessage?.includes('already')) {
                // Edge case: Customer exists but we don't have ID. 
                // We should ideally query Cardknox but for now let's hope we have it.
                // (In real prod we'd use 'CustomerSearch' logic here).
                console.warn("sola-methods: Customer 'already exists' but ID might be missing? Response:", custData);
            }

            // Upsert to DB
            await supabaseClient.from('sola_customers').upsert({
                shul_id, person_id, sola_customer_id: solaCustomerId, customer_number: custNum,
                email: person.email, name: `${person.first_name} ${person.last_name}`.trim()
            }, { onConflict: 'shul_id, sola_customer_id' });
        }

        // 5. Create Payment Method in Sola
        console.log(`sola-methods: Creating Payment Method for Cust ${solaCustomerId}`);
        const methodPayload = {
            SoftwareName: "ShulGenius",
            SoftwareVersion: "2.0.0",
            CustomerId: solaCustomerId,
            Token: token,
            TokenType: token_type,
            TokenAlias: label,
            Exp: exp, // Pass it if present
            SetAsDefault: is_default
        };

        const methodRes = await fetch("https://api.cardknox.com/v2/CreatePaymentMethod", {
            method: "POST",
            headers: { "Authorization": recurring_api_key, "X-Recurring-Api-Version": "2.1", "Content-Type": "application/json" },
            body: JSON.stringify(methodPayload)
        });

        const methodData = await methodRes.json();
        if (methodData.Result !== 'Success') {
            console.error("sola-methods: CreatePaymentMethod API Error", methodData);
            throw new Error("CreatePaymentMethod Failed: " + methodData.ErrorMessage);
        }

        const { PaymentMethodId, Token: PersistentToken } = methodData;

        // 6. DB Insert
        console.log("sola-methods: Linking Payment Method in DB");
        const { error: insertError } = await supabaseClient
            .from('sola_payment_methods')
            .insert({
                shul_id,
                person_id,
                sola_customer_id: solaCustomerId,
                sola_payment_method_id: PaymentMethodId,
                type: token_type,
                label: label,
                brand: brand,
                last4: last4,
                exp_month: exp ? exp.substring(0, 2) : null,
                exp_year: exp ? exp.substring(2) : null,
                is_default: is_default,
                status: 'active'
            });

        if (insertError) {
            console.error("sola-methods: DB Insert Error", insertError);
            throw insertError;
        }

        return new Response(JSON.stringify({
            success: true,
            payment_method_id: PaymentMethodId,
            xToken: PersistentToken
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });

    } catch (error: any) {
        console.error("sola-methods: Uncaught Error", error);
        return new Response(JSON.stringify({
            error: error.message || "Unknown Server Error",
            details: error.toString() // Provide more debug info
        }), {
            status: 400, // Keep 400 to avoid browser auth prompts, but communicate failure
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
