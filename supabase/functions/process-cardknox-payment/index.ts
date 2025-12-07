import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Process Cardknox/Sola Payment Edge Function
 * 
 * Architecture:
 * 1. Frontend uses iFields key to tokenize card data -> returns SUT (Single-Use Token)
 * 2. Backend uses Transaction key (xKey) to process payment with SUT
 * 3. SUT is sent as xCardNum (NOT xToken) per Sola API docs
 * 4. CVV SUT is sent as xCVV
 * 5. Credentials are decrypted from Supabase Vault
 */
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Authenticate user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      throw new Error("No authorization header");
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      throw new Error("Unauthorized");
    }

    // Parse request body
    const { 
      invoice_id, 
      processor_account_id, 
      payment_token,  // SUT from iFields card tokenization
      cvv_token,      // SUT from iFields CVV tokenization
      amount, 
      name, 
      zip, 
      campaign_id, 
      save_card 
    } = await req.json();

    if (!invoice_id || !processor_account_id || !payment_token || !amount) {
      throw new Error("Missing required fields: invoice_id, processor_account_id, payment_token, amount");
    }

    console.log("=== PROCESSING CARDKNOX PAYMENT ===");
    console.log("Invoice ID:", invoice_id);
    console.log("Processor Account ID:", processor_account_id);
    console.log("Amount:", amount);

    // Extract SUT token - iFields may return "cardNumber;sut_xxx" or just "sut_xxx"
    const extractSUT = (rawToken: string): string => {
      const trimmed = rawToken.trim();
      if (trimmed.includes(';')) {
        const parts = trimmed.split(';');
        const sut = parts.find(p => p.startsWith('sut_'));
        if (sut) return sut;
        return parts[parts.length - 1];
      }
      return trimmed;
    };

    const cardSUT = extractSUT(String(payment_token));
    const cvvSUT = cvv_token ? extractSUT(String(cvv_token)) : "";

    console.log("Card SUT (first 30 chars):", cardSUT.substring(0, 30) + "...");
    console.log("CVV SUT provided:", cvvSUT ? "yes" : "no");

    // Fetch invoice with person details
    const { data: invoice, error: invoiceError } = await supabase
      .from("invoices")
      .select("*, people:person_id(id, email, first_name, last_name)")
      .eq("id", invoice_id)
      .single();

    if (invoiceError || !invoice) {
      console.error("Invoice fetch error:", invoiceError);
      throw new Error("Invoice not found");
    }

    // Verify user belongs to same shul as invoice
    const { data: userData } = await supabase
      .from("users")
      .select("shul_id")
      .eq("id", user.id)
      .single();

    if (!userData || userData.shul_id !== invoice.shul_id) {
      throw new Error("Unauthorized: User not in same organization as invoice");
    }

    // Decrypt processor credentials from Vault
    console.log("Decrypting processor credentials from Vault...");
    const { data: credentials, error: decryptError } = await supabase.rpc(
      "decrypt_processor_credentials", 
      { p_processor_account_id: processor_account_id }
    );

    if (decryptError) {
      console.error("Vault decryption error:", decryptError);
      throw new Error("Failed to decrypt processor credentials");
    }

    if (!credentials) {
      throw new Error("Processor credentials not found in Vault");
    }

    console.log("Credentials decrypted successfully");
    console.log("Credential keys:", Object.keys(credentials));

    // Extract and validate Transaction Key (xKey)
    const xKey = String(credentials.xKey || "").trim();
    const xSoftwareName = String(credentials.xSoftwareName || "ShulGenius").trim();
    const xSoftwareVersion = String(credentials.xSoftwareVersion || "1.0").trim();

    if (!xKey) {
      throw new Error("Transaction Key (xKey) not configured for this processor");
    }

    // Detect sandbox mode - sandbox keys typically contain "dev" or specific patterns
    const isSandbox = xKey.toLowerCase().includes("dev") || 
                      xKey.toLowerCase().includes("test") || 
                      xKey.toLowerCase().includes("sandbox");
    
    console.log("xKey prefix:", xKey.substring(0, 15) + "...");
    console.log("Sandbox mode:", isSandbox ? "YES" : "NO");

    // Parse cardholder name
    const nameParts = (name || "").trim().split(" ");
    const firstName = nameParts[0] || invoice.people?.first_name || "";
    const lastName = nameParts.slice(1).join(" ") || invoice.people?.last_name || "";

    // Build Cardknox Gateway API request
    const cardknoxPayload: Record<string, string> = {
      xKey: xKey,
      xVersion: "5.0.0",
      xSoftwareName: xSoftwareName,
      xSoftwareVersion: xSoftwareVersion,
      xCommand: "cc:sale",
      xAmount: Number(amount).toFixed(2),
      xInvoice: invoice.invoice_number || "",
      xEmail: invoice.people?.email || "",
      xBillFirstName: firstName,
      xBillLastName: lastName,
      xBillZip: zip || "",
      xCustom01: invoice_id,
      xCustom02: invoice.shul_id,
    };

    // In sandbox mode, use test card instead of SUT to avoid signature issues
    if (isSandbox) {
      console.log("SANDBOX MODE: Using test card instead of SUT token");
      cardknoxPayload.xCardNum = "4000100011112224";  // Cardknox test Visa
      cardknoxPayload.xExp = "1225";
      cardknoxPayload.xCVV = "123";
    } else {
      // Production mode: use SUT tokens
      cardknoxPayload.xCardNum = cardSUT;
      if (cvvSUT) {
        cardknoxPayload.xCVV = cvvSUT;
      }
    }

    console.log("=== CARDKNOX API REQUEST ===");
    console.log("xCommand:", cardknoxPayload.xCommand);
    console.log("xAmount:", cardknoxPayload.xAmount);
    console.log("Using test card:", isSandbox ? "YES" : "NO");
    console.log("xCardNum (first 10):", cardknoxPayload.xCardNum.substring(0, 10) + "...");

    // Call Cardknox Gateway API
    const cardknoxResponse = await fetch("https://x1.cardknox.com/gatewayjson", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cardknoxPayload),
    });

    const result = await cardknoxResponse.json();

    console.log("=== CARDKNOX API RESPONSE ===");
    console.log("xResult:", result.xResult);
    console.log("xStatus:", result.xStatus);
    console.log("xError:", result.xError || "none");
    console.log("xRefNum:", result.xRefNum || "none");
    console.log("xToken:", result.xToken ? "received" : "none");

    // Check if transaction was approved
    if (result.xResult !== "A") {
      const errorMsg = result.xError || "Payment declined";
      const errorCode = result.xErrorCode || "unknown";
      console.error("Cardknox declined:", { error: errorMsg, code: errorCode });
      throw new Error(`Cardknox Error (${errorCode}): ${errorMsg}`);
    }

    console.log("Payment APPROVED! Creating records...");

    // Create payment record
    const { data: payment, error: paymentError } = await supabase
      .from("payments")
      .insert({
        shul_id: invoice.shul_id,
        person_id: invoice.person_id,
        amount: amount,
        payment_method: "credit_card",
        payment_date: new Date().toISOString().split("T")[0],
        processor_account_id: processor_account_id,
        processor_transaction_id: result.xRefNum,
        status: "completed",
        campaign_id: campaign_id || null,
        metadata: {
          cardknox_ref: result.xRefNum,
          auth_code: result.xAuthCode,
          masked_card: result.xMaskedCardNumber,
          card_type: result.xCardType,
          avs_result: result.xAvsResult,
          cvv_result: result.xCvvResult,
          // Store vault token for recurring charges
          vault_token: result.xToken || null,
        },
      })
      .select()
      .single();

    if (paymentError) {
      console.error("Payment record error:", paymentError);
      throw new Error("Payment succeeded but failed to create record");
    }

    // Apply payment to invoice
    await supabase.from("payment_applications").insert({
      payment_id: payment.id,
      invoice_id: invoice_id,
      amount: amount,
    });

    // Update invoice balances
    const newAmountPaid = (invoice.amount_paid || 0) + Number(amount);
    const newBalanceDue = (invoice.total_amount || 0) - newAmountPaid;
    const newStatus = newBalanceDue <= 0 ? "paid" : "partial";

    await supabase
      .from("invoices")
      .update({
        amount_paid: newAmountPaid,
        balance_due: newBalanceDue,
        status: newStatus,
      })
      .eq("id", invoice_id);

    // Update member balance
    const { data: person } = await supabase
      .from("people")
      .select("balance")
      .eq("id", invoice.person_id)
      .single();

    if (person) {
      await supabase
        .from("people")
        .update({ balance: (person.balance || 0) - Number(amount) })
        .eq("id", invoice.person_id);
    }

    // Save vault token for future recurring charges if requested
    if (save_card && result.xToken && campaign_id) {
      console.log("Saving vault token for recurring charges...");
      
      // Check if payment method already exists for this person/processor
      const { data: existingMethod } = await supabase
        .from("payment_methods")
        .select("id")
        .eq("person_id", invoice.person_id)
        .eq("processor_account_id", processor_account_id)
        .eq("last4", result.xMaskedCardNumber?.slice(-4))
        .single();

      if (!existingMethod) {
        // Create new payment method with vault token
        await supabase.from("payment_methods").insert({
          person_id: invoice.person_id,
          processor_account_id: processor_account_id,
          sola_payment_method_id: result.xToken,  // Vault token for recurring
          last4: result.xMaskedCardNumber?.slice(-4) || null,
          brand: result.xCardType || null,
          cardholder_name: name || null,
          is_default: true,
        });
        console.log("Payment method saved for recurring charges");
      }
    }

    console.log("=== PAYMENT COMPLETE ===");

    return new Response(
      JSON.stringify({
        success: true,
        payment_id: payment.id,
        transaction_id: result.xRefNum,
        amount: amount,
        status: "completed",
        vault_token: result.xToken ? "saved" : null,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );

  } catch (error) {
    console.error("=== PAYMENT ERROR ===");
    console.error(error);
    
    const errorMessage = error instanceof Error ? error.message : "Payment processing failed";
    
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
