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
            cardholder_name,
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

        const { xKey, recurring_api_key, xSoftwareName, xSoftwareVersion } = creds;

        const effectiveRecurringKey = recurring_api_key || xKey;
        const effectiveSoftwareName = xSoftwareName || "ShulGenius";
        const effectiveSoftwareVersion = xSoftwareVersion || "2.0.0";

        // DEBUG CONTEXT CAPTURE
        const credKeys = Object.keys(creds);
        const debugContext = {
            credKeys,
            hasXKey: !!xKey,
            hasRecurringKey: !!recurring_api_key,
            usingFallback: !recurring_api_key && !!xKey,
            recurringKeyPreview: effectiveRecurringKey ? `...${effectiveRecurringKey.slice(-4)}` : 'N/A'
        };

        console.log("sola-methods: Credentials object keys:", credKeys);
        console.log(`sola-methods: xKey present? ${!!xKey}, Recurring Key present? ${!!recurring_api_key}`);
        if (effectiveRecurringKey) console.log(`sola-methods: Effective Recurring Key (last 4): ...${effectiveRecurringKey.slice(-4)}`);

        // 3a. SECURITY: AUTHENTICATION & AUTHORIZATION
        // PRIORITIZE BODY TOKEN: The Authorization header often contains the Anon Key (service role for edge function invoker),
        // but we need the actual user's session token to verify identity via auth.getUser().
        let authToken = body.user_token;

        if (!authToken) {
            console.log("sola-methods: No user_token in body, falling back to Authorization header");
            authToken = req.headers.get('Authorization')?.replace('Bearer ', '');
        } else {
            console.log("sola-methods: Using user_token from request body");
        }

        if (!authToken) {
            throw new Error("Missing Authorization Header or user_token");
        }

        const { data: { user }, error: userError } = await supabaseClient.auth.getUser(authToken);

        if (userError || !user) {
            console.error("sola-methods: Auth Error", userError);
            throw new Error(`Unauthorized: Invalid Token (${userError?.message || 'Unknown'})`);
        }

        // Check if user is admin (bypass) OR owner
        // Fetch person to check owner
        const { data: personReq, error: personReqError } = await supabaseClient
            .from('people')
            .select('shul_id')
            .eq('id', person_id)
            .single();

        if (personReqError || !personReq) {
            console.error(`sola-methods: Person look up failed for ID: ${person_id}`);
            console.error(`Error Details:`, JSON.stringify(personReqError));

            throw new Error(`Person not found (ID: ${person_id}, DB Error: ${personReqError?.message || 'No rows returned'})`);
        }

        // Verify Shul ID matches request
        if (personReq.shul_id !== shul_id) {
            throw new Error("Shul ID mismatch");
        }

        // Check ownership
        let isAuthorized = false;

        // Check for admin role first
        // Check for admin role first
        const { data: roles, error: rolesError } = await supabaseClient
            .from('user_roles')
            .select('role, shul_id')
            .eq('user_id', user.id);

        if (rolesError) {
            console.error("sola-methods: Error fetching roles", rolesError);
        }

        console.log(`sola-methods: Checking Auth for User ${user.id}`);
        console.log(`sola-methods: Found Roles:`, JSON.stringify(roles));

        const isPlatformAdmin = roles?.some(r => r.role === 'platform_admin');
        const isShulAdmin = roles?.some(r => r.shul_id === shul_id && ['shul_admin', 'super_admin'].includes(r.role));

        const isAdmin = isPlatformAdmin || isShulAdmin;

        if (isAdmin) {
            isAuthorized = true;
        } else {
            console.warn("sola-methods: User is not admin and people.user_id does not exist. Cannot verify ownership.");
        }

        if (!isAuthorized) {
            console.error(`sola-methods: User ${user.id} attempted to modify person ${person_id} without permission.`);
            const debugInfo = JSON.stringify({ user_id: user.id, roles: roles, shul_id: shul_id });
            throw new Error(`Unauthorized: You do not have permission. Debug: ${debugInfo}`);
        }

        // 4. Ensure Sola Customer Exists
        let solaCustomerId = '';
        const { data: existingCust } = await supabaseClient
            .from('sola_customers')
            .select('sola_customer_id')
            .eq('shul_id', shul_id)
            .eq('person_id', person_id)
            .single();

        // URL is constant for all environments (Sandbox/Prod determined by Key)
        const SOLA_API_BASE = "https://api.cardknox.com/v2";

        console.log(`sola-methods: Using API Base: ${SOLA_API_BASE}`);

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
                SoftwareName: effectiveSoftwareName,
                SoftwareVersion: effectiveSoftwareVersion,
                CustomerNumber: custNum,
                Email: person.email || '',
                BillFirstName: person.first_name,
                BillLastName: person.last_name
            };

            const custRes = await fetch(`${SOLA_API_BASE}/CreateCustomer`, {
                method: "POST",
                headers: { "Authorization": effectiveRecurringKey, "X-Recurring-Api-Version": "2.1", "Content-Type": "application/json" },
                body: JSON.stringify(custPayload)
            });
            const custData = await custRes.json();


            if (custData.Result === 'Error' && !custData.ErrorMessage?.includes('already')) {
                console.error("sola-methods: CreateCustomer API Error", custData);
                const errorDetails = custData.ErrorMessage || custData.Error || JSON.stringify(custData);
                const err = new Error("CreateCustomer Failed: " + errorDetails);
                (err as any).debugContext = debugContext;
                throw err;
            }
            solaCustomerId = custData.CustomerId;

            if (!solaCustomerId && custData.ErrorMessage?.includes('already')) {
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
            SoftwareName: effectiveSoftwareName,
            SoftwareVersion: effectiveSoftwareVersion,
            CustomerId: solaCustomerId,
            Token: token,
            TokenType: token_type,
            TokenAlias: label,
            Exp: exp,
            SetAsDefault: is_default
        };

        const methodRes = await fetch("https://api.cardknox.com/v2/CreatePaymentMethod", {
            method: "POST",
            headers: { "Authorization": effectiveRecurringKey, "X-Recurring-Api-Version": "2.1", "Content-Type": "application/json" },
            body: JSON.stringify(methodPayload)
        });

        const methodData = await methodRes.json();
        // cardknox returns 'S' for success
        if (methodData.Result !== 'S' && methodData.Result !== 'Success') {
            console.error("sola-methods: CreatePaymentMethod API Error", methodData);
            const errorDetails = methodData.ErrorMessage || methodData.Error || JSON.stringify(methodData);
            const err = new Error("CreatePaymentMethod Failed: " + errorDetails);
            (err as any).debugContext = debugContext;
            throw err;
        }

        // DEBUG: Log all keys in methodData to see what we actually got
        console.log("sola-methods: CreatePaymentMethod Response Keys:", Object.keys(methodData));

        const { PaymentMethodId } = methodData;

        // Try to find the token in various fields
        const PersistentToken = methodData.Token || methodData.xToken || methodData.PaymentMethodId;

        // Ensure we don't save a token that is actually optional or missing
        if (!PersistentToken) {
            console.error("sola-methods: Critical - No Token found in response", methodData);
            throw new Error("Failed to retrieve payment token from gateway");
        }

        // 6. DB Insert
        console.log("sola-methods: Linking Payment Method in DB");

        // Map 'cc' to 'card' for DB enum compatibility
        let dbType = token_type;
        if (token_type === 'cc') dbType = 'card';
        // Fallback for case-insensitivity or whitespace
        if (typeof token_type === 'string' && token_type.trim().toLowerCase() === 'cc') dbType = 'card';

        console.log(`sola-methods: DB Type Mapping: '${token_type}' -> '${dbType}'`);

        console.log(`sola-methods: Linking Payment Method in DB. Brand: ${brand}, Last4: ${last4}`);

        const { error: insertError } = await supabaseClient
            .from('sola_payment_methods')
            .insert({
                shul_id,
                person_id,
                sola_customer_id: solaCustomerId,
                sola_payment_method_id: PersistentToken,
                type: dbType,
                cardholder_name: cardholder_name,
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

        // 6b. Sync to public payment_methods table (Critical for Portal/Billing visibility)
        // This table is what the frontend uses.
        console.log("sola-methods: Syncing to public payment_methods table");

        const { error: publicInsertError } = await supabaseClient
            .from('payment_methods')
            .upsert({
                person_id,
                processor_account_id: processor_account_id, // Ensure this variable is available in scope
                sola_customer_id: solaCustomerId,
                sola_payment_method_id: PersistentToken, // The token
                cardholder_name: cardholder_name,
                label: label,
                brand: brand,
                last4: last4,
                exp_month: exp ? parseInt(exp.substring(0, 2)) : null,
                exp_year: exp ? parseInt(exp.substring(2)) : null,
                is_default: is_default
            }, { onConflict: 'sola_payment_method_id' }); // Assuming unique constraint or just insert

        if (publicInsertError) {
            console.error("sola-methods: Public DB Sync Error", publicInsertError);
            // We don't throw here to avoid failing the whole flow if just the sync fails, 
            // but we log it. logic: The card is saved in Sola and sola_payment_methods, so it works for billing.
            // But it won't show in portal. 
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

        // Check for specific error types if needed
        const status = error.message.includes("Unauthorized") ? 401 : 400;

        return new Response(JSON.stringify({
            success: false,
            error: error.message || "Unknown Server Error",
            details: error.toString(),
            debug_context: error.debugContext || "No context provided"
        }), {
            status: status,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
