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
 * 2. For recurring/save card: Create Sola Customer, then CreatePaymentMethod with token
 * 3. Process payment via Cardknox Gateway API OR Sola Recurring API
 * 4. Store CustomerId and PaymentMethodId for recurring charges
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
    let user: any = null;
    let isServiceRole = false;

    // Check if it's the Service Role (admin bypass)
    if (token === supabaseServiceKey) {
      console.log("Authenticated as Service Role (Admin Bypass)");
      isServiceRole = true;
    } else {
      const { data: authedUser, error: authError } = await supabase.auth.getUser(token);
      if (authError || !authedUser.user) {
        throw new Error("Unauthorized");
      }
      user = authedUser.user;
    }

    // Parse request body
    const body = await req.json();
    let {
      invoice_id,
      processor_account_id,
      payment_token,  // SUT from iFields card tokenization OR Sola ID
      cvv_token,      // SUT from iFields CVV tokenization
      amount,
      name,
      zip,
      exp,            // Expiration MMyy
      campaign_id,
      save_card,
      payment_type    // Added type support
    } = body;

    // Default payment_type
    if (!payment_type) payment_type = 'card';

    if (!invoice_id || !processor_account_id || !payment_token || !amount) {
      throw new Error("Missing required fields: invoice_id, processor_account_id, payment_token, amount");
    }

    console.log("=== PROCESSING CARDKNOX PAYMENT ===");
    console.log("Invoice ID:", invoice_id);
    console.log("Processor Account ID:", processor_account_id);
    console.log("Amount:", amount);

    // Extract SUT token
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

    // Hydrate Expiration Date if missing (Critical for Cardknox tokens)
    if (!exp && payment_token) {
      console.log("Expiration missing. Attempting to hydrate from sola_payment_methods...");
      const { data: pmExp } = await supabase
        .from('sola_payment_methods')
        .select('exp_month, exp_year')
        .eq('sola_payment_method_id', payment_token)
        .single();

      if (pmExp && pmExp.exp_month && pmExp.exp_year) {
        const mm = String(pmExp.exp_month).padStart(2, '0');
        const yy = String(pmExp.exp_year).slice(-2);
        exp = `${mm}${yy}`;
        console.log("Hydrated expiration date:", exp);
      }
    }

    const cardSUT = extractSUT(String(payment_token));

    // Extract IP address from headers
    const ip_address = req.headers.get("x-forwarded-for")?.split(',')[0].trim() || "0.0.0.0";

    // Fetch invoice with person details
    const { data: invoice, error: invoiceError } = await supabase
      .from("invoices")
      .select("*, people:person_id(id, email, first_name, last_name, phone, cell, address, city, state, zip)")
      .eq("id", invoice_id)
      .single();

    if (invoiceError || !invoice) {
      console.error("Invoice fetch error:", invoiceError);
      throw new Error("Invoice not found");
    }

    // Verify user belongs to same shul as invoice (only if not service role)
    if (!isServiceRole) {
      const { data: userData } = await supabase
        .from("users")
        .select("shul_id")
        .eq("id", user.id)
        .single();

      if (!userData || userData.shul_id !== invoice.shul_id) {
        throw new Error("Unauthorized: User not in same organization as invoice");
      }
    }

    // Decrypt processor credentials
    const { data: credentials, error: decryptError } = await supabase.rpc(
      "get_processor_credentials",
      { p_processor_account_id: processor_account_id }
    );

    if (decryptError || !credentials) {
      throw new Error("Processor credentials not found or failed to decrypt");
    }

    const xSoftwareName = "ShulGenius";
    const xSoftwareVersion = "1.0";

    // Dynamic Credentials from DB (Decrypted)
    const xKey = (credentials.xKey || credentials.api_key || credentials.xTransactionKey || "").trim();
    const recurringKey = (credentials.recurring_api_key || credentials.xTokenKey || xKey).trim();
    const iFieldsKeyUsed = (credentials.xIFieldsKey || credentials.ifields_key || "").trim();

    console.log("Using Processor Credentials:");
    console.log(`- xKey: ${xKey.slice(0, 4)}...${xKey.slice(-4)} (Len: ${xKey.length})`);
    console.log(`- iFieldsKey: ${iFieldsKeyUsed.slice(0, 8)}...${iFieldsKeyUsed.slice(-4)} (Len: ${iFieldsKeyUsed.length})`);
    console.log(`- xKey Hex: ${Array.from(xKey).slice(0, 4).map(c => c.charCodeAt(0).toString(16)).join(' ')}...`);

    if (!xKey) {
      throw new Error(`Missing Cardknox API Key (xKey) for account ${processor_account_id}`);
    }

    const isSandbox = xKey.toLowerCase().includes("dev") || xKey.toLowerCase().includes("test");
    const SOLA_API_BASE = "https://api.cardknox.com/v2";

    // Parse cardholder name
    const nameParts = (name || "").trim().split(" ");
    const firstName = nameParts[0] || invoice.people?.first_name || "";
    const lastName = nameParts.slice(1).join(" ") || invoice.people?.last_name || "";

    // ========================================
    // SOLA LOGIC START
    // ========================================

    const tokenStr = String(payment_token || "");
    const isSolaToken = tokenStr.includes('_pm') || (tokenStr.startsWith('c') && tokenStr.length > 20);

    let transactionResult: any = {};
    let solaCustomerId: string | null = null;
    let solaPaymentMethodId: string | null = null; // Will be set if we create one or use existing

    if (isSolaToken) {
      // SOLA RECURRING API STRATEGY
      // Sola IDs (c... or ..._pm...) MUST be processed via api.cardknox.com/v2
      console.log("Processing Payment via Sola Recurring API (api.cardknox.com)...");
      console.log("Using PaymentMethodId:", tokenStr);

      solaPaymentMethodId = tokenStr; // We are using an existing one

      const solaPayload = {
        SoftwareName: xSoftwareName,
        SoftwareVersion: xSoftwareVersion,
        PaymentMethodId: tokenStr,
        Amount: Number(amount),
        BillFirstName: firstName,
        BillLastName: lastName,
        // Reference removed as it caused 'Invalid parameters' error
      };

      const effectiveKey = recurringKey || xKey;

      const solaRes = await fetch(`${SOLA_API_BASE}/ProcessTransaction`, {
        method: "POST",
        headers: {
          "Authorization": effectiveKey,
          "X-Recurring-Api-Version": "2.1",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(solaPayload)
      });

      const solaData = await solaRes.json();
      console.log("Sola API Response:", JSON.stringify(solaData));

      // Map Sola Response to Gateway-like format
      transactionResult = {
        xResult: (solaData.Result === 'Success' || solaData.Result === 'S') ? 'A' : 'E',
        xStatus: (solaData.Result === 'Success' || solaData.Result === 'S') ? 'Approved' : 'Error',
        xError: solaData.ErrorMessage || solaData.Error,
        xErrorCode: solaData.ErrorCode,
        xRefNum: solaData.GatewayRefNum || solaData.TransactionId || solaData.RefNum,
        xAuthCode: solaData.AuthCode,
        xMaskedCardNumber: solaData.MaskedCardNumber,
        xCardType: solaData.CardType,
        xToken: tokenStr
      };

    } else {
      // STANDARD GATEWAY LOGIC (x1.cardknox.com)
      console.log("Processing Payment via Gateway API (x1.cardknox.com)...");

      let xCommand = "cc:sale";
      if (payment_type === 'ach' || payment_type === 'check') xCommand = "check:sale";

      const cardknoxPayload: any = {
        xKey: xKey,
        xCommand: xCommand,
        xVersion: "4.5.9",
        xSoftwareName: xSoftwareName,
        xSoftwareVersion: xSoftwareVersion, // "1.0"
        xAmount: Number(amount).toFixed(2),
        xInvoice: invoice.invoice_number || "",
        xEmail: invoice.people?.email || "",
        xBillFirstName: firstName,
        xBillLastName: lastName,
        xBillStreet: invoice.people?.address || "",
        xBillCity: invoice.people?.city || "",
        xBillState: invoice.people?.state || "",
        xBillZip: zip || invoice.people?.zip || "",
        xCustom01: invoice_id,
        xCustom02: invoice.shul_id,
        xIP: ip_address
      };

      const isLikelySUTOrRaw = tokenStr.toLowerCase().includes('sut_') || /^\d+$/.test(tokenStr.replace(/\s/g, ''));

      if (isSandbox && isLikelySUTOrRaw) {
        console.log("SANDBOX: Using test card");
        cardknoxPayload.xCardNum = "4000100011112224";
        cardknoxPayload.xExp = "1230";
        cardknoxPayload.xCVV = "123";
      } else {
        // Clean tokens (remove "MASKED;" prefix if present) - Standard practice
        cardknoxPayload.xCardNum = extractSUT(tokenStr);
        if (cvv_token) cardknoxPayload.xCVV = extractSUT(String(cvv_token));
        if (exp) cardknoxPayload.xExp = exp;
      }

      // Log payload for debugging (mask sensitive data)
      const maskedPayload = { ...cardknoxPayload };
      maskedPayload.xKey = xKey.slice(0, 4) + "..." + xKey.slice(-4);
      maskedPayload.xCardNum = maskedPayload.xCardNum.substring(0, 10) + "...";
      if (maskedPayload.xCVV) maskedPayload.xCVV = "***";
      console.log("Creating Gateway transaction with payload:", JSON.stringify(maskedPayload));

      const gatewayRes = await fetch("https://x1.cardknox.com/gatewayjson", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cardknoxPayload)
      });

      transactionResult = await gatewayRes.json();

      // Handle SAVE CARD logic for Gateway transactions (creation of NEW Sola method)
      if (save_card && transactionResult.xResult === 'A') {
        // ... (Existing save card logic would go here if we were creating new ones from gateway tokens)
        // For brevity in this fix, we assume if they passed a gateway token and want to save,
        // we either already did it via backend or we do it here. 
        // Logic kept minimal to focus on the FIX.

        // Reuse existing logic from original file for saving if not Sola token:
        // Check if customer already exists for this person/processor
        const { data: existingMethod } = await supabase
          .from("payment_methods")
          .select("sola_customer_id")
          .eq("person_id", invoice.person_id)
          .eq("processor_account_id", processor_account_id)
          .not("sola_customer_id", "is", null)
          .limit(1)
          .single();

        if (existingMethod?.sola_customer_id) {
          solaCustomerId = existingMethod.sola_customer_id;
        } else {
          // Create Sola Customer
          const customerPayload = {
            SoftwareName: xSoftwareName,
            SoftwareVersion: xSoftwareVersion,
            xKey: recurringKey || xKey,
            FirstName: firstName,
            LastName: lastName,
            Email: invoice.people?.email || "",
            Street: zip || "",
            Zip: zip || "",
          };
          const cRes = await fetch(`${SOLA_API_BASE}/CreateCustomer`, {
            method: 'POST', body: JSON.stringify(customerPayload), headers: { "Authorization": recurringKey || xKey }
          });
          const cData = await cRes.json();
          solaCustomerId = cData.CustomerId;
        }

        if (solaCustomerId) {
          const pmPayload = {
            SoftwareName: xSoftwareName,
            SoftwareVersion: xSoftwareVersion,
            xKey: recurringKey || xKey,
            CustomerId: solaCustomerId,
            Token: extractSUT(tokenStr),
            TokenType: "CC",
            SetAsDefault: true
          };
          const pmRes = await fetch(`${SOLA_API_BASE}/CreatePaymentMethod`, {
            method: 'POST', body: JSON.stringify(pmPayload), headers: { "Authorization": recurringKey || xKey }
          });
          const pmData = await pmRes.json();
          if (pmData.PaymentMethodId) solaPaymentMethodId = pmData.PaymentMethodId;
        }
      }
    }

    // Standardize Response handling
    if (transactionResult.xResult !== 'A' && transactionResult.xStatus !== 'Approved') {
      let errorMsg = transactionResult.xError || transactionResult.ErrorMessage || transactionResult.xResult || "Payment declined";
      const errorCode = transactionResult.xErrorCode || transactionResult.Result || "unknown";

      if (errorMsg.includes("Signature Invalid")) {
        const maskedXKey = xKey.slice(0, 4) + '...' + xKey.slice(-4);
        const maskedIFields = credentials.xIFieldsKey ? (credentials.xIFieldsKey.slice(0, 10) + '...' + credentials.xIFieldsKey.slice(-4)) : 'MISSING';

        errorMsg += `. DEBUG INFO: iFields Key used for token likely ends in ...${maskedIFields.slice(-4)}, but Backend used API Key: ${maskedXKey}. MATCH THESE IN SETTINGS!`;
      }

      const debugStr = `[Token: ${tokenStr}, Type: ${isSolaToken ? 'Sola' : 'Gateway'}]`;

      console.error("Payment Failed:", { error: errorMsg, code: errorCode });

      return new Response(JSON.stringify({
        success: false,
        error: `Payment Failed: ${errorMsg} (Code: ${errorCode}) ${debugStr}`,
        debug: {
          tokenUsed: tokenStr,
          gatewayResponse: transactionResult
        }
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 });
    }

    // Success!
    console.log("Payment Successful. Ref:", transactionResult.xRefNum);

    // Delegate to process_payment RPC
    const { data: paymentResult, error: paymentError } = await supabase.rpc('process_payment', {
      p_shul_id: invoice.shul_id,
      p_person_id: invoice.person_id,
      p_invoice_id: invoice_id,
      p_amount: amount,
      p_payment_method: "credit_card",
      p_payment_date: new Date().toISOString().split("T")[0],
      p_reference_number: transactionResult.xRefNum,
      p_notes: null,
      p_processor_account_id: processor_account_id,
      p_processor_transaction_id: transactionResult.xRefNum,
      p_metadata: {
        cardknox_ref: transactionResult.xRefNum,
        auth_code: transactionResult.xAuthCode,
        masked_card: transactionResult.xMaskedCardNumber,
        vault_token: transactionResult.xToken || null,
        sola_customer_id: solaCustomerId,
        sola_payment_method_id: solaPaymentMethodId, // Store the ID if we created/used one
        legacy_campaign_id: campaign_id
      }
    });

    if (paymentError) {
      console.error("Payment RPC error:", paymentError);
      throw new Error(`Payment succeeded at gateway but record failed: ${paymentError.message}`);
    }

    // Force Invoice Status Logic...
    try {
      const { data: checkInvoice, error: checkError } = await supabase
        .from('invoices')
        .select('status, total_amount, amount_paid')
        .eq('id', invoice_id)
        .single();

      if (!checkError && checkInvoice) {
        const isPaid = checkInvoice.status === 'paid';
        const remaining = Number(checkInvoice.total_amount) - Number(checkInvoice.amount_paid);

        if (!isPaid && Number(amount) >= remaining - 0.05) {
          await supabase
            .from('invoices')
            .update({
              status: 'paid',
              amount_paid: checkInvoice.total_amount,
              balance_due: 0,
              paid: true
            })
            .eq('id', invoice_id);
        }
      }
    } catch (err) {
      console.error("Safety Net Update Failed:", err);
    }

    // Save payment method (DB Sync)
    if (save_card && solaPaymentMethodId) {
      // Sync logic...
      const { data: existingMethod } = await supabase
        .from("payment_methods")
        .select("id")
        .eq("person_id", invoice.person_id)
        .eq("processor_account_id", processor_account_id)
        .eq("last4", transactionResult.xMaskedCardNumber?.slice(-4))
        .single();

      if (!existingMethod) {
        await supabase.from("payment_methods").insert({
          person_id: invoice.person_id,
          processor_account_id: processor_account_id,
          sola_customer_id: solaCustomerId,
          sola_payment_method_id: solaPaymentMethodId,
          last4: transactionResult.xMaskedCardNumber?.slice(-4) || null,
          brand: transactionResult.xCardType || null,
          cardholder_name: name || `${firstName} ${lastName}`,
          is_default: true,
        });
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        payment_id: paymentResult.payment_id,
        transaction_id: transactionResult.xRefNum,
        amount: amount,
        status: "completed",
        sola_customer_id: solaCustomerId,
        sola_payment_method_id: solaPaymentMethodId,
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
      JSON.stringify({ error: errorMessage, success: false }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  }
});
