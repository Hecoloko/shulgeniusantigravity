import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Initialize Supabase client
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get the authorization header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      throw new Error("No authorization header");
    }

    // Verify the user
    const token = authHeader.replace("Bearer ", "");
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      throw new Error("Unauthorized");
    }

    // Get request body
    const { invoice_id, processor_account_id, payment_token, amount, cvv_token, name, zip, campaign_id, save_card } =
      await req.json();

    if (!invoice_id || !processor_account_id || !payment_token || !amount) {
      throw new Error("Missing required fields");
    }

    console.log("Processing Cardknox payment for invoice:", invoice_id);
    console.log("Processor account ID:", processor_account_id);
    console.log("Raw payment token (first 50 chars):", String(payment_token).substring(0, 50));
    console.log("Raw CVV token (first 50 chars):", cvv_token ? String(cvv_token).substring(0, 50) : "none");

    // ✅ CRITICAL: iFields returns tokens in format "cardNumber;sutToken" 
    // We need to extract ONLY the SUT token part (after semicolon)
    let rawPaymentToken = String(payment_token).trim();
    let actualPaymentToken = rawPaymentToken;
    
    // Check if token contains semicolon (cardNumber;token format)
    if (rawPaymentToken.includes(';')) {
      const parts = rawPaymentToken.split(';');
      // The SUT token is the part that starts with "sut_"
      actualPaymentToken = parts.find(p => p.startsWith('sut_')) || parts[parts.length - 1];
      console.log("Extracted SUT token from combined format");
    }
    
    // Same for CVV token
    let rawCvvToken = cvv_token ? String(cvv_token).trim() : "";
    let actualCvvToken = rawCvvToken;
    
    if (rawCvvToken.includes(';')) {
      const cvvParts = rawCvvToken.split(';');
      actualCvvToken = cvvParts.find(p => p.startsWith('sut_')) || cvvParts[cvvParts.length - 1];
      console.log("Extracted CVV token from combined format");
    }

    console.log("Using payment token (first 50 chars):", actualPaymentToken.substring(0, 50));

    // Fetch invoice details
    const { data: invoice, error: invoiceError } = await supabase
      .from("invoices")
      .select("*, people:person_id(email, first_name, last_name)")
      .eq("id", invoice_id)
      .single();

    if (invoiceError || !invoice) {
      throw new Error("Invoice not found");
    }

    // Verify user has access to this invoice
    const { data: userData } = await supabase.from("users").select("shul_id").eq("id", user.id).single();

    if (!userData || userData.shul_id !== invoice.shul_id) {
      throw new Error("Unauthorized");
    }

    // Decrypt processor credentials
    const { data: credentials, error: decryptError } = await supabase.rpc("decrypt_processor_credentials", {
      p_processor_account_id: processor_account_id,
    });

    if (decryptError || !credentials) {
      console.error("Decryption error:", decryptError);
      throw new Error("Failed to retrieve payment processor credentials");
    }

    console.log("Successfully decrypted credentials");
    console.log("Credentials keys available:", Object.keys(credentials));
    
    // ✅ CRITICAL: Trim all credential values to remove any whitespace
    const xKey = (credentials.xKey || "").trim();
    const xSoftwareName = (credentials.xSoftwareName || "ShulGenius").trim();
    const xSoftwareVersion = (credentials.xSoftwareVersion || "1.0").trim();
    
    console.log("xKey prefix:", xKey.substring(0, 20) + "...");
    console.log("xIFieldsKey prefix:", credentials.xIFieldsKey?.substring(0, 20) + "...");
    
    if (!xKey) {
      throw new Error("Missing transaction key (xKey) in processor credentials");
    }

    // Prepare Cardknox API request
    const cardknoxUrl = "https://x1.cardknox.com/gatewayjson";

    // Parse name from form (split first/last)
    const [firstNameFromForm = "", ...restName] = (name || "").trim().split(" ");
    const lastNameFromForm = restName.join(" ");

    const cardknoxData: any = {
      xKey: xKey, // ✅ Use trimmed key
      xVersion: "5.0.0",
      xSoftwareName: xSoftwareName,
      xSoftwareVersion: xSoftwareVersion,
      xCommand: "cc:sale",
      xAmount: Number(amount).toFixed(2),
      xToken: actualPaymentToken,
      xInvoice: invoice.invoice_number,
      xEmail: invoice.people?.email || "",
      xBillFirstName: firstNameFromForm || invoice.people?.first_name || "",
      xBillLastName: lastNameFromForm || invoice.people?.last_name || "",
      xBillZip: zip || "",
      xCustom01: invoice_id,
      xCustom02: invoice.shul_id,
    };

    // Add CVV token if provided (Cardknox uses xCVV for tokenized CVV)
    if (actualCvvToken) {
      cardknoxData.xCVV = actualCvvToken;
    }

    console.log("Calling Cardknox API with data:", {
      xKey: cardknoxData.xKey?.substring(0, 20) + "...",
      xCommand: cardknoxData.xCommand,
      xAmount: cardknoxData.xAmount,
      xToken: cardknoxData.xToken?.substring(0, 50) + "...",
      xCVV: cardknoxData.xCVV ? cardknoxData.xCVV.substring(0, 20) + "..." : "not provided",
    });

    // Make API request to Cardknox
    const cardknoxResponse = await fetch(cardknoxUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(cardknoxData),
    });

    const cardknoxResult = await cardknoxResponse.json();

    console.log("Cardknox API full response:", JSON.stringify(cardknoxResult));

    // Check if transaction was approved
    if (cardknoxResult.xResult !== "A") {
      const cardknoxError = cardknoxResult.xError || "Payment declined";
      const errorCode = cardknoxResult.xErrorCode || "unknown";

      console.error("Cardknox error:", { error: cardknoxError, code: errorCode });

      throw new Error(`Cardknox Error (${errorCode}): ${cardknoxError}`);
    }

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
        processor_transaction_id: cardknoxResult.xRefNum,
        status: "completed",
        metadata: {
          cardknox_response: cardknoxResult,
          masked_card: cardknoxResult.xMaskedCardNumber || null,
          auth_code: cardknoxResult.xAuthCode || null,
        },
      })
      .select()
      .single();

    if (paymentError) {
      console.error("Payment record error:", paymentError);
      throw new Error("Failed to create payment record");
    }

    // Apply payment to invoice
    const { error: applicationError } = await supabase.from("payment_applications").insert({
      payment_id: payment.id,
      invoice_id: invoice_id,
      amount: amount,
    });

    if (applicationError) {
      console.error("Payment application error:", applicationError);
      throw new Error("Failed to apply payment to invoice");
    }

    // Update invoice amounts
    const newAmountPaid = (invoice.amount_paid || 0) + amount;
    const newBalanceDue = (invoice.total_amount || 0) - newAmountPaid;
    const newStatus = newBalanceDue <= 0 ? "paid" : "partial";

    const { error: invoiceUpdateError } = await supabase
      .from("invoices")
      .update({
        amount_paid: newAmountPaid,
        balance_due: newBalanceDue,
        status: newStatus,
      })
      .eq("id", invoice_id);

    if (invoiceUpdateError) {
      console.error("Invoice update error:", invoiceUpdateError);
    }

    // Update member balance
    const { data: person } = await supabase.from("people").select("balance").eq("id", invoice.person_id).single();

    if (person) {
      const newBalance = (person.balance || 0) - amount;
      await supabase.from("people").update({ balance: newBalance }).eq("id", invoice.person_id);
    }

    // Save card for campaign if requested
    if (save_card && campaign_id) {
      try {
        console.log("Saving payment method for campaign:", campaign_id);

        // Check if member already has a saved card for this campaign
        const { data: existingMethod } = await supabase
          .from("subscriptions")
          .select("metadata")
          .eq("person_id", invoice.person_id)
          .eq("campaign_id", campaign_id)
          .eq("status", "active")
          .single();

        // Store card info in subscription metadata for future recurring charges
        if (existingMethod) {
          await supabase
            .from("subscriptions")
            .update({
              processor_account_id: processor_account_id,
              metadata: {
                ...((existingMethod.metadata as any) || {}),
                saved_card: {
                  last4: cardknoxResult.xMaskedCardNumber?.slice(-4),
                  brand: cardknoxResult.xCardType,
                  token: payment_token,
                  saved_at: new Date().toISOString(),
                },
              },
            })
            .eq("person_id", invoice.person_id)
            .eq("campaign_id", campaign_id)
            .eq("status", "active");

          console.log("Updated subscription with saved card info");
        }
      } catch (saveError) {
        console.error("Error saving card for campaign:", saveError);
        // Don't throw - payment already succeeded
      }
    }

    console.log("Payment processed successfully");

    return new Response(
      JSON.stringify({
        success: true,
        payment_id: payment.id,
        transaction_id: cardknoxResult.xRefNum,
        amount: amount,
        status: "completed",
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error) {
    console.error("Error in process-cardknox-payment:", error);
    const errorMessage = error instanceof Error ? error.message : "Payment processing failed";
    return new Response(
      JSON.stringify({
        error: errorMessage,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      },
    );
  }
});
