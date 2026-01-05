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

        // 1. Parse Request
        const { action, person_id, shul_id, processor_account_id } = await req.json();

        if (!processor_account_id || !action) {
            throw new Error("Missing required fields: processor_account_id, action");
        }

        // 2. Fetch Credentials
        const { data: creds, error: credError } = await supabaseClient
            .rpc('get_processor_credentials', { p_processor_account_id: processor_account_id });

        if (credError || !creds) {
            console.error("Cred Error", credError);
            throw new Error("Failed to retrieve processor credentials");
        }

        const { xKey, recurring_api_key } = creds; // Expecting JSON stored credentials

        if (action === 'get_or_create_customer') {
            if (!person_id || !shul_id) throw new Error("Missing person_id or shul_id");

            // A. Check if exists in DB
            const { data: existing } = await supabaseClient
                .from('sola_customers')
                .select('*')
                .eq('shul_id', shul_id)
                .eq('person_id', person_id)
                .single();

            if (existing) {
                return new Response(JSON.stringify({ sola_customer_id: existing.sola_customer_id, is_new: false }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
                });
            }

            // B. Fetch Person Details
            const { data: person } = await supabaseClient
                .from('people')
                .select('*')
                .eq('id', person_id)
                .single();

            if (!person) throw new Error("Person not found");

            // C. Create in Sola
            const custNum = `${shul_id.substring(0, 8)}-${person_id.substring(0, 8)}`; // Shorten for compatibility? Sola might support long strings.
            // Sola CustomerNumber limit is 50 chars usually.
            // Let's use full UUID if possible or truncated. 
            // 36 chars is fine.

            const customerPayload = {
                SoftwareName: "ShulGenius",
                SoftwareVersion: "2.0.0",
                CustomerNumber: custNum, // using a derived ID
                Email: person.email || '',
                BillFirstName: person.first_name,
                BillLastName: person.last_name,
                BillStreet: person.address || '',
                BillCity: person.city || '',
                BillState: person.state || '',
                BillZip: person.zip || '',
                BillPhone: person.phone || person.mobile || ''
            };

            const solaRes = await fetch("https://api.cardknox.com/v2/CreateCustomer", {
                method: "POST",
                headers: {
                    "Authorization": recurring_api_key,
                    "X-Recurring-Api-Version": "2.1",
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(customerPayload)
            });

            const solaData = await solaRes.json();

            if (solaData.Result !== 'Success' && solaData.Result !== 'Error') {
                // Sola might return Error if dup?
                // If already exists, we might need to search it?
                // "CustomerNumber already in use" -> perform GetCustomer?
            }

            if (solaData.Result === 'Error') {
                // Handle duplicate logic or error
                console.error("Sola Create Error", solaData);
                throw new Error("Sola Error: " + solaData.ErrorMessage);
            }

            const newCustomerId = solaData.CustomerId;

            // D. Insert into DB
            const { error: insertError } = await supabaseClient
                .from('sola_customers')
                .insert({
                    shul_id,
                    person_id,
                    sola_customer_id: newCustomerId,
                    customer_number: custNum,
                    email: person.email,
                    name: `${person.first_name} ${person.last_name}`.trim()
                });

            if (insertError) throw insertError;

            return new Response(JSON.stringify({ sola_customer_id: newCustomerId, is_new: true }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({ error: "Unknown action" }), { status: 400, headers: corsHeaders });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
