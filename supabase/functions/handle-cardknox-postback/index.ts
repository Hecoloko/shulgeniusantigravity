
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Handle Cardknox Postback Edge Function
 * 
 * Receives POST requests from Cardknox for transaction updates (Approved, Declined, Error).
 * Cardknox sends data as form-urlencoded or JSON depending on configuration.
 * 
 * Key Fields typically sent by Cardknox:
 * - xResult: 'A' (Approved), 'D' (Declined), 'E' (Error)
 * - xRefNum: Transaction ID
 * - xStatus: Status message
 * - xAmount: Transaction amount
 * - xCustom01, xCustom02: Custom fields passed during transaction (Invoice ID, Shul ID)
 * - xMaskedCardNumber: Last 4 digits
 * - xCardType: 'Visa', etc.
 */
serve(async (req) => {
    // Handle CORS preflight requests
    if (req.method === "OPTIONS") {
        return new Response(null, { headers: corsHeaders });
    }

    try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const supabase = createClient(supabaseUrl, supabaseServiceKey);

        // Parse Request Body
        // Cardknox sends x-www-form-urlencoded by default for Postbacks
        const contentType = req.headers.get("content-type") || "";
        let data: Record<string, string> = {};

        if (contentType.includes("application/json")) {
            data = await req.json();
        } else if (contentType.includes("application/x-www-form-urlencoded")) {
            const formData = await req.formData();
            formData.forEach((value, key) => {
                data[key] = value.toString();
            });
        } else {
            // Try text and parse basic form data manually if needed
            const text = await req.text();
            try {
                data = JSON.parse(text);
            } catch {
                // Fallback simple parser
                text.split('&').forEach(pair => {
                    const [key, val] = pair.split('=');
                    if (key) data[decodeURIComponent(key)] = decodeURIComponent(val || '');
                });
            }
        }

        console.log("=== CARDKNOX POSTBACK RECEIVED ===");
        console.log("Result:", data.xResult);
        console.log("RefNum:", data.xRefNum);
        console.log("Amount:", data.xAmount);

        const invoiceId = data.xCustom01;
        const shulId = data.xCustom02; // We passed this as xCustom02 in process-cardknox-payment

        if (!invoiceId && !shulId) {
            console.warn("Missing context (Invoice/Shul ID). ID might be recurring or external.");
            // We can still try to log it if we can find the RefNum in our system
        }

        // 1. Log the raw event (Optional, could create a 'webhook_logs' table later)

        // 2. Handle Recurring Payment Success (xResult = 'A')
        // If this is a subsequent recurring charge, it might not have our xCustom01 (Invoice ID).
        // It SHOULD have the customer/token info.

        if (data.xResult === 'A') {
            const amount = parseFloat(data.xAmount || '0');
            const refNum = data.xRefNum;
            const maskedCard = data.xMaskedCardNumber;
            const cardType = data.xCardType;

            // Check if we already have a payment record for this RefNum
            const { data: existingPayment } = await supabase
                .from('payments')
                .select('id')
                .eq('processor_transaction_id', refNum)
                .single();

            if (existingPayment) {
                console.log("Payment already recorded:", existingPayment.id);
                return new Response("OK (Duplicate)", { status: 200, headers: corsHeaders });
            }

            // It's a NEW transaction. 
            // If we have an Invoice ID (xCustom01), it's likely the initial transaction or a specific invoice pay.
            // If NO Invoice ID, it's likely a recurring auto-charge.

            if (invoiceId) {
                // We probably recorded this synchronously in process-cardknox-payment, 
                // but if that failed or this is async, we ensure record exists.
                // Actually, process-cardknox-payment creates the record immediately upon API success response.
                // So existence of invoiceId usually implies we handled it.
                // But let's verify.
                console.log("Has Invoice ID, likely synchronous payment. Skipping duplicate record creation.");
                // TODO: Update status if it was 'pending'?
            } else {
                // RECURRING / STANDALONE CHARGE
                // We need to find the user via Token or previous reference? 
                // Cardknox might verify xCustom fields are preserved in recurring schedules?
                // If not, we rely on xToken or xMaskedCardNumber + Name to find the user?
                // Ideally we need Sola Customer ID passed back? 

                // For now, let's look for a Payment Method or Person matching this data
                // This is tricky without a direct link. 
                // In the `process-cardknox-payment`, we can set `xDescription` or similar to hold data?

                console.log("Recurring/Independent Charge detected (No Invoice ID).");

                // NOTE: For MVP, we might just log this. 
                // To fully support recurring, we need to ensure Cardknox preserves our ShulID context.
                // Assuming xCustom02 IS preserved (Shul ID):
                if (shulId) {
                    // Try to find person by card hash? Dangerous.
                    // Better: We need to enable `Save Custom Fields` in Cardknox recurring settings.

                    // Fallback: If we can't link to a person, we might create a 'Unallocated' payment?
                    // Let's create a payment record with null person_id if needed, or try to match email?
                    const email = data.xEmail;
                    let personId = null;

                    if (email) {
                        const { data: person } = await supabase
                            .from('people')
                            .select('id')
                            .eq('email', email)
                            .eq('shul_id', shulId)
                            .limit(1)
                            .single();
                        if (person) personId = person.id;
                    }

                    if (shulId) {
                        await supabase.from('payments').insert({
                            shul_id: shulId,
                            person_id: personId, // might be null
                            amount: amount,
                            payment_method: 'credit_card',
                            status: 'completed',
                            processor_transaction_id: refNum,
                            payment_date: new Date().toISOString(),
                            notes: `Cardknox Recurring/Postback: ${data.xDescription || ''}`,
                            metadata: {
                                card_type: cardType,
                                masked_card: maskedCard,
                                raw_postback: data
                            }
                        });
                        console.log("Logged standalone payment.");
                    }
                }
            }
        }

        return new Response("OK", { status: 200, headers: corsHeaders });

    } catch (error: any) {
        console.error("Postback Error:", error);
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }
});
