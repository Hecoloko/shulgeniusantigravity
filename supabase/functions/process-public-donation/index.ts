import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.21.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Process Public Donation Edge Function
 * 
 * This function handles donations from anonymous users on the public shul website.
 * It creates/finds person records, invoices, and processes payments.
 * Supports: Cardknox (direct) and Stripe (Checkout Session).
 */
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const {
      shul_id,
      first_name,
      last_name,
      email,
      phone,
      amount,
      campaign_id,
      campaign_name,
      processor_account_id,
      payment_token,
      cvv_token,
      cardholder_name,
      zip,
      payment_type,
      frequency,
      duration,
      installments,

      notes,
      exp, // Expiration date (MM/YY)
      return_url, // URL to redirect back to
    } = await req.json();

    // Validate required fields
    if (!shul_id || !first_name || !last_name || !email || !amount || !campaign_id || !processor_account_id) {
      throw new Error("Missing required fields");
    }

    console.log("=== PROCESSING PUBLIC DONATION ===");
    console.log("Shul ID:", shul_id);
    console.log("Donor:", first_name, last_name, email);
    console.log("Amount:", amount);
    console.log("Campaign:", campaign_name);

    // Find or create person record using service role (bypasses RLS)
    let personId: string;

    // Use ilike for case-insensitive email matching to handle the unique constraint
    const { data: existingPerson, error: findError } = await supabase
      .from('people')
      .select('id')
      .eq('shul_id', shul_id)
      .ilike('email', email.trim())
      .maybeSingle();

    if (findError) {
      console.error("Error finding person:", findError);
    }

    if (existingPerson) {
      personId = existingPerson.id;
      console.log("Found existing person:", personId);
    } else {
      // Try to insert, but handle duplicate key gracefully
      const { data: newPerson, error: personError } = await supabase
        .from('people')
        .insert({
          shul_id: shul_id,
          first_name: first_name,
          last_name: last_name,
          email: email.toLowerCase().trim(),
          phone: phone || null,
        })
        .select('id')
        .single();

      if (personError) {
        // If duplicate key error, try to find the existing person again
        if (personError.code === '23505') {
          console.log("Duplicate detected, fetching existing person...");
          const { data: retryPerson } = await supabase
            .from('people')
            .select('id')
            .eq('shul_id', shul_id)
            .ilike('email', email.trim())
            .maybeSingle();

          if (retryPerson) {
            personId = retryPerson.id;
            console.log("Found existing person on retry:", personId);
          } else {
            console.error("Person creation error:", personError);
            throw new Error("Failed to create donor record");
          }
        } else {
          console.error("Person creation error:", personError);
          throw new Error("Failed to create donor record");
        }
      } else {
        personId = newPerson.id;
        console.log("Created new person:", personId);
      }
    }

    // Create invoice
    const invoiceNumber = `DON-${Date.now().toString(36).toUpperCase()}`;
    const donationAmount = parseFloat(amount);

    const { data: invoice, error: invoiceError } = await supabase
      .from('invoices')
      .insert({
        shul_id: shul_id,
        person_id: personId,
        invoice_number: invoiceNumber,
        total_amount: donationAmount,
        balance_due: donationAmount,
        status: 'sent',
        notes: notes || `Online Donation - ${campaign_name}`,
        metadata: {
          payment_type: payment_type,
          frequency: payment_type === 'recurring' ? frequency : null,
          duration: payment_type === 'recurring' ? duration : null,
          installments: payment_type === 'installments' ? installments : null,
          source: 'public_donation',
        }
      })
      .select()
      .single();

    if (invoiceError) {
      console.error("Invoice creation error:", invoiceError);
      throw new Error("Failed to create invoice");
    }

    console.log("Created invoice:", invoice.id);

    // Create invoice item
    await supabase.from('invoice_items').insert({
      invoice_id: invoice.id,
      description: `Donation to ${campaign_name}`,
      quantity: 1,
      unit_price: donationAmount,
      total_amount: donationAmount,
      campaign_id: campaign_id,
    });

    // Decrypt processor credentials from Vault
    console.log("Decrypting processor credentials...");
    const { data: credentials, error: decryptError } = await supabase.rpc(
      "decrypt_processor_credentials",
      { p_processor_account_id: processor_account_id }
    );

    if (decryptError || !credentials) {
      console.error("Credential decryption error:", decryptError);
      throw new Error("Failed to load payment processor");
    }

    // --- CHECK FOR STRIPE OR CARDKNOX ---

    if (credentials.stripe_secret_key) {
      // === STRIPE FLOW ===
      console.log("Detected Stripe Processor. Creating Checkout Session...");

      const stripe = new Stripe(credentials.stripe_secret_key, {
        apiVersion: '2023-10-16',
      });

      // Variables payment_type, frequency are already available from destructuring above


      let mode: 'payment' | 'subscription' = 'payment';
      let priceData: any = {
        currency: 'usd',
        product_data: {
          name: `Donation to ${campaign_name}`,
        },
        unit_amount: Math.round(donationAmount * 100),
      };

      // Handle Recurring & Installment Logic
      if ((payment_type === 'recurring' && frequency) || payment_type === 'installments') {
        mode = 'subscription';

        let interval: 'day' | 'week' | 'month' | 'year' = 'month';
        let intervalCount = 1;
        let cancelAt: number | null = null;

        // Installments Logic
        if (payment_type === 'installments') {
          const numInstallments = parseInt(installments || '1');
          // Recalculate monthly amount
          priceData.unit_amount = Math.round((donationAmount / numInstallments) * 100);

          // Default frequency for installments is usually monthly
          // Default frequency for installments is usually monthly
          // if (frequency) ... (using default frequency if provided)

          // Set auto-cancellation
          const endDate = new Date();
          endDate.setMonth(endDate.getMonth() + numInstallments);
          // Add a buffer of 1 day to ensure the last billing cycle triggers before cancellation
          // Actually, cancel_at should be slightly AFTER the last one.
          // But Checkout 'cancel_at' is for the Subscription itself.
          cancelAt = Math.floor(endDate.getTime() / 1000);

          console.log(`Setting up Installments: ${numInstallments} payments of ${(priceData.unit_amount / 100)}`);
        }

        // Recurring Logic
        else {
          switch (frequency) {
            case 'daily': interval = 'day'; break;
            case 'weekly': interval = 'week'; break;
            case 'quarterly': interval = 'month'; intervalCount = 3; break;
            case 'monthly':
            case 'monthly_hebrew':
            default: interval = 'month'; break;
          }

          // Duration Logic
          if (duration && duration !== 'indefinitely') {
            const durationMonths = parseInt(duration);
            if (!isNaN(durationMonths)) {
              const endDate = new Date();
              // Approximation for months. 
              // If frequency is 'weekly' and duration is '6 months', it's tricky. 
              // Frontend 'duration' options are mostly "Months".
              endDate.setMonth(endDate.getMonth() + durationMonths);
              cancelAt = Math.floor(endDate.getTime() / 1000);
            }
          }
        }

        priceData.recurring = {
          interval: interval,
          interval_count: intervalCount,
        };

        console.log(`Subscription Config: ${interval} x ${intervalCount}, CancelAt: ${cancelAt}`);

        if (cancelAt) {
          // We can't put cancel_at directly on session.create top level for mode=subscription?
          // Actually 'subscription_data.cancel_at' 
        }
      }

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [{
          price_data: priceData,
          quantity: 1,
        }],
        mode: mode,
        // Redirect back to the donation page with success flag or a dedicated success page
        // Redirect back to the donation page with success flag
        // Use provided return_url or fallback to origin (frontend handles the params)
        success_url: `${return_url || req.headers.get('origin') || 'http://localhost:8080'}?success=true&session_id={CHECKOUT_SESSION_ID}&invoice_id=${invoice.id}&amount=${amount}&email=${email}`,
        cancel_url: `${return_url || req.headers.get('origin') || 'http://localhost:8080'}`,

        customer_email: email,
        metadata: {
          invoice_id: invoice.id,
          person_id: personId,
          shul_id: shul_id,
          processor_account_id: processor_account_id,
          campaign_id: campaign_id,
          source: 'public_donation'
        },
        // IMPORTANT: For subscriptions, metadata must be on subscription_data for it to propagate to invoices!
        ...(mode === 'subscription' ? {
          subscription_data: {
            metadata: {
              invoice_id: invoice.id,
              person_id: personId,
              shul_id: shul_id,
              processor_account_id: processor_account_id,
              campaign_id: campaign_id,
              source: 'public_donation_recurring'
            },
            ...(cancelAt ? { cancel_at: cancelAt } : {})
          }
        } : {})
      });

      console.log("Stripe Session Created:", session.id);

      return new Response(
        JSON.stringify({
          success: true,
          checkout_url: session.url,
          invoice_id: invoice.id,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        }
      );

    } else {
      // === CARDKNOX FLOW ===
      console.log("Detected Cardknox/Other Processor. Proceeding with Gate...");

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

      const cardSUT = extractSUT(String(payment_token || ""));
      const cvvSUT = cvv_token ? extractSUT(String(cvv_token)) : "";

      const xKey = String(credentials.xKey || "").trim();
      const xSoftwareName = String(credentials.xSoftwareName || "ShulGenius").trim();
      const xSoftwareVersion = String(credentials.xSoftwareVersion || "1.0").trim();

      if (!xKey) {
        throw new Error("Payment processor configuration missing (xKey/Stripe Key not found)");
      }

      // Detect sandbox mode
      const isSandbox = xKey.toLowerCase().includes("dev") ||
        xKey.toLowerCase().includes("test") ||
        xKey.toLowerCase().includes("sandbox");

      console.log("Sandbox mode:", isSandbox ? "YES" : "NO");

      // Parse cardholder name
      const nameParts = (cardholder_name || "").trim().split(" ");
      const cardFirstName = nameParts[0] || first_name;
      const cardLastName = nameParts.slice(1).join(" ") || last_name;

      // Build Cardknox payload
      const cardknoxPayload: Record<string, string> = {
        xKey: xKey,
        xVersion: "5.0.0",
        xSoftwareName: xSoftwareName,
        xSoftwareVersion: xSoftwareVersion,
        xCommand: "cc:sale",
        xAmount: donationAmount.toFixed(2),
        xInvoice: invoiceNumber,
        xEmail: email,
        xBillFirstName: cardFirstName,
        xBillLastName: cardLastName,
        xBillZip: zip || "",
        xCustom01: invoice.id,
        xCustom02: shul_id,
      };

      // In sandbox mode, use test card
      if (isSandbox) {
        console.log("Using test card for sandbox");
        cardknoxPayload.xCardNum = "4000100011112224";
        cardknoxPayload.xExp = "1230";
        cardknoxPayload.xCVV = "123";
      } else {
        cardknoxPayload.xCardNum = cardSUT;
        if (cvvSUT) {
          cardknoxPayload.xCVV = cvvSUT;
        }
        if (exp) {
          // Format expected by Cardknox: MMYY
          // Input is MM/YY, so remove slash
          cardknoxPayload.xExp = exp.replace('/', '');
        }
      }

      console.log("Processing Cardknox payment...");

      // Call Cardknox Gateway API
      const cardknoxResponse = await fetch("https://x1.cardknox.com/gatewayjson", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cardknoxPayload),
      });

      const result = await cardknoxResponse.json();

      console.log("Cardknox response:", result.xResult, result.xError || "");

      if (result.xResult !== "A") {
        const errorMsg = result.xError || "Payment declined";
        throw new Error(errorMsg);
      }

      console.log("Payment APPROVED!");

      // Create payment record
      const { data: payment, error: paymentError } = await supabase
        .from("payments")
        .insert({
          shul_id: shul_id,
          person_id: personId,
          amount: donationAmount,
          payment_method: "credit_card",
          payment_date: new Date().toISOString().split("T")[0],
          processor_account_id: processor_account_id,
          processor_transaction_id: result.xRefNum,
          status: "completed",
          campaign_id: campaign_id,
          metadata: {
            cardknox_ref: result.xRefNum,
            auth_code: result.xAuthCode,
            masked_card: result.xMaskedCardNumber,
            card_type: result.xCardType,
            source: 'public_donation',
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
        invoice_id: invoice.id,
        amount: donationAmount,
      });

      // Update invoice
      await supabase
        .from("invoices")
        .update({
          amount_paid: donationAmount,
          balance_due: 0,
          status: "paid",
        })
        .eq("id", invoice.id);

      // Update member balance
      const { data: person } = await supabase
        .from("people")
        .select("balance")
        .eq("id", personId)
        .single();

      if (person) {
        await supabase
          .from("people")
          .update({ balance: (person.balance || 0) - donationAmount })
          .eq("id", personId);
      }

      console.log("=== DONATION COMPLETE ===");

      return new Response(
        JSON.stringify({
          success: true,
          payment_id: payment.id,
          invoice_id: invoice.id,
          transaction_id: result.xRefNum,
          amount: donationAmount,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        }
      );
    }
  } catch (error) {
    console.error("=== DONATION ERROR ===");
    console.error(error);

    const errorMessage = error instanceof Error ? error.message : "Donation processing failed";

    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
