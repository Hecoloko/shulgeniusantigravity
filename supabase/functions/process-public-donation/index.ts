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
    console.log("Donor:", "REDACTED"); // Privacy: Do not log name/email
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

    // Create invoice number but do NOT insert to DB yet (Atomic RPC will do it)
    const invoiceNumber = `DON-${Date.now().toString(36).toUpperCase()}`;
    const donationAmount = parseFloat(amount);

    /* REMOVED: Sequential Invoice Creation - moved to RPC
    const { data: invoice, error: invoiceError } = await supabase.from('invoices')...
    */

    // We still need an Invoice ID for Cardknox 'xCustom01', but since we haven't created it,
    // we will generate a UUID here to pass to both Cardknox and the RPC
    const invoiceId = crypto.randomUUID();

    console.log("Generated Invoice ID for transaction:", invoiceId);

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

      // === STRIPE: Create Invoice DB Record First (Draft/Sent) ===
      // Check for Stripe requires an existing invoice ID for metadata/webhooks
      console.log("Creating Invoice for Stripe Session...");
      const { data: stripeInvoice, error: sInvError } = await supabase
        .from('invoices')
        .insert({
          id: invoiceId, // Use the generated UUID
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
            source: 'public_donation_stripe',
          }
        })
        .select()
        .single();

      if (sInvError) throw new Error("Failed to create invoice for Stripe: " + sInvError.message);

      await supabase.from('invoice_items').insert({
        invoice_id: invoiceId,
        description: `Donation to ${campaign_name}`,
        quantity: 1,
        unit_price: donationAmount,
        total_amount: donationAmount,
        campaign_id: campaign_id,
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
        success_url: `${return_url || req.headers.get('origin') || 'https://shulgenius2.vercel.app'}?success=true&session_id={CHECKOUT_SESSION_ID}&invoice_id=${invoiceId}&amount=${amount}&email=${email}`,
        cancel_url: `${return_url || req.headers.get('origin') || 'https://shulgenius2.vercel.app'}`,

        customer_email: email,
        metadata: {
          invoice_id: invoiceId,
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
              invoice_id: invoiceId,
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
          invoice_id: invoiceId, // Passed generated ID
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
        xCustom01: invoiceId,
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


      // === ATOMIC DATABASE TRANSACTION ===
      console.log("Payment approved. Executing Atomic DB Transaction...");

      const { data: rpcResult, error: rpcError } = await supabase.rpc('process_donation_transaction', {
        p_user_id: personId,
        p_amount: donationAmount,
        p_payment_method_id: 'cardknox_token',
        p_campaign_id: campaign_id,
        p_invoice_number: invoiceNumber,
        p_transaction_id: result.xRefNum // Pass Cardknox RefNum for Idempotency
      });

      if (rpcError) {
        console.error("RPC Error:", rpcError);
        // CRITICAL: Payment succeeded but DB failed.
        // In a real system, we'd queue a retry or alert admin.
        throw new Error("Payment succeeded but database record failed. Ref: " + result.xRefNum);
      }

      const { payment_id: paymentId, invoice_id: finalInvoiceId } = rpcResult;

      /* REMOVED: Sequential updates (payments, applications, invoices, people) - handled by RPC */


      console.log("=== DONATION COMPLETE ===");

      // Log Activity
      try {
        await supabase.from('activity_logs').insert({
          shul_id: shul_id,
          type: 'donation',
          status: 'completed',
          person_id: personId,
          entity_type: 'payment',
          entity_id: paymentId,
          description: `Public donation of $${donationAmount.toFixed(2)} to ${campaign_name}`,
          metadata: {
            campaign_id: campaign_id,
            amount: donationAmount,
            processor_id: processor_account_id,
            transaction_id: result.xRefNum,
            source: 'public_web'
          }
        });
      } catch (logErr) {
        console.error("Log error:", logErr);
      }

      return new Response(
        JSON.stringify({
          success: true,
          payment_id: paymentId,
          invoice_id: finalInvoiceId,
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
