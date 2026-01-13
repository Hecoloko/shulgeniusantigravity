import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log(`Received request: ${req.method}`);

    // 1. Auth Verification
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.error("Missing Authorization header");
      throw new Error("Missing Authorization header");
    }

    const token = authHeader.replace('Bearer ', '');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify the user token
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);

    if (userError || !user) {
      console.error("Invalid token:", userError);
      return new Response(JSON.stringify({ error: "Unauthorized", details: userError }), { status: 401, headers: corsHeaders });
    }

    console.log(`Authenticated user: ${user.id}`);

    // Parse body parameters
    let targetSubscriptionId: string | undefined;
    try {
      const body = await req.json();
      targetSubscriptionId = body.subscription_id;
    } catch (e) {
      // Body might be empty if triggered by cron
    }

    console.log(`Starting recurring billing processor... Target: ${targetSubscriptionId || 'ALL'}`);

    // Get today's date
    const today = new Date().toISOString().split('T')[0];

    // Build query
    let query = supabase
      .from('subscriptions')
      .select(`
        *,
        person:people(id, first_name, last_name, email, balance),
        campaign:campaigns(id, name)
      `)
      .eq('status', 'active');

    // If target ID provided, run specific sub (ignoring date). Otherwise run all due.
    if (targetSubscriptionId) {
      query = query.eq('id', targetSubscriptionId);
    } else {
      query = query.lte('next_billing_date', today);
    }

    const { data: dueSubscriptions, error: subsError } = await query;

    if (subsError) throw subsError;

    console.log(`Found ${dueSubscriptions?.length || 0} subscriptions due for billing`);

    const results = [];

    for (const subscription of dueSubscriptions || []) {
      try {
        console.log(`Processing subscription ${subscription.id} for ${subscription.person?.first_name} ${subscription.person?.last_name}`);

        // Check if subscription has saved payment method
        const savedCard = subscription.metadata?.saved_card;
        const hasPaymentMethod = savedCard && savedCard.token;

        if (!hasPaymentMethod) {
          console.log(`Subscription ${subscription.id} has no saved payment method - generating invoice only`);
        }

        // Create invoice for this billing cycle
        const invoiceNumber = `INV-${Date.now()}-${subscription.id.slice(0, 8)}`;

        const { data: invoice, error: invoiceError } = await supabase
          .from('invoices')
          .insert({
            shul_id: subscription.shul_id,
            person_id: subscription.person_id,
            invoice_number: invoiceNumber,
            invoice_date: today,
            due_date: today,
            status: 'sent',
            subscription_id: subscription.id, // Explicitly link subscription
            subtotal: subscription.amount,
            tax_amount: 0,
            total_amount: subscription.amount,
            amount_paid: 0,
            balance_due: subscription.amount,
            notes: `Auto-generated from subscription: ${subscription.subscription_name}`,
            metadata: {
              subscription_id: subscription.id,
              campaign_id: subscription.campaign_id,
              auto_billing: hasPaymentMethod
            }
          })
          .select()
          .single();

        if (invoiceError) throw invoiceError;

        // Add invoice line item
        await supabase
          .from('invoice_items')
          .insert({
            invoice_id: invoice.id,
            description: subscription.subscription_name,
            quantity: 1,
            unit_price: subscription.amount,
            total_amount: subscription.amount,
            campaign_id: subscription.campaign_id
          });

        // Process payment ONLY if saved card exists
        if (hasPaymentMethod) {
          // Resolve processor_account_id associated with the saved card
          let processorAccountId = subscription.processor_account_id;
          let cardExp = '';
          let paymentType = 'card'; // Default to card

          if (savedCard.token) { // Always try to enrich data from DB if token exists
            console.log(`Looking up payment method details for token: ${savedCard.token}`);

            // 1. Try to find logic/exp in sola_payment_methods
            const { data: pmData, error: pmError } = await supabase
              .from('sola_payment_methods')
              .select('processor_account_id, exp_month, exp_year, type')
              .eq('sola_payment_method_id', savedCard.token)
              .single();

            if (pmError) {
              console.error("Error looking up payment method:", pmError);
            }

            if (pmData) {
              console.log("Found payment method data:", JSON.stringify(pmData));

              if (pmData.type) paymentType = pmData.type;

              // FORCE use of the processor account where the token is vaulted.
              // We cannot charge a token from Account A using keys from Account B.
              if (pmData.processor_account_id) {
                processorAccountId = pmData.processor_account_id;
                console.log(`Using Processor Account from Payment Method: ${processorAccountId}`);
              }

              // Format MMYY for expiration if available
              if (pmData.exp_month && pmData.exp_year) {
                const mm = String(pmData.exp_month).padStart(2, '0');
                const yy = String(pmData.exp_year).slice(-2);
                cardExp = `${mm}${yy}`;
                console.log(`Resolved Expiration Date: ${cardExp}`);
              } else {
                console.warn("Payment method found but missing exp_month or exp_year");
              }
            } else {
              console.warn("No payment method found for this token in sola_payment_methods");
            }
          }

          if (!processorAccountId) {
            // 2. Fallback: Get default processor for the shul
            // CRITICAL: Only fetch Cardknox processors. Stripe/others not supported for this flow yet.
            const { data: defaultProc } = await supabase
              .from('processor_accounts')
              .select('id, processor:payment_processors!inner(processor_type)')
              .eq('shul_id', subscription.shul_id)
              .eq('is_active', true)
              .eq('processor.processor_type', 'cardknox')
              .limit(1)
              .single();

            if (defaultProc) processorAccountId = defaultProc.id;
          }

          if (!processorAccountId) {
            console.warn(`Skipping subscription ${subscription.id}: No valid Cardknox processor found`);
            // We don't throw, just skip payment but keep invoice
            results.push({
              subscription_id: subscription.id,
              status: 'skipped_payment',
              invoice_id: invoice.id,
              error: 'No valid Cardknox processor found for auto-billing'
            });
            continue; // Skip the invoke
          }

          // Double check the processor type if it came from metadata/lookup
          // We need to ensure we don't send Stripe accounts to Cardknox function
          const { data: procCheck } = await supabase
            .from('processor_accounts')
            .select('processor:payment_processors!inner(processor_type)')
            .eq('id', processorAccountId)
            .single();

          if (procCheck?.processor?.processor_type !== 'cardknox') {
            console.warn(`Skipping subscription ${subscription.id}: Resolved processor is not Cardknox (${procCheck?.processor?.processor_type})`);
            results.push({
              subscription_id: subscription.id,
              status: 'skipped_payment',
              invoice_id: invoice.id,
              error: `Processor mismatch: Expected Cardknox, got ${procCheck?.processor?.processor_type}`
            });
            continue;
          }

          const { data: paymentResult, error: paymentError } = await supabase.functions.invoke(
            'process-cardknox-payment',
            {
              body: {
                invoice_id: invoice.id,
                amount: subscription.amount,
                processor_account_id: processorAccountId,
                payment_token: savedCard.token,
                exp: cardExp, // Pass expiration date
                name: savedCard.cardholder_name || `${subscription.person?.first_name} ${subscription.person?.last_name}`,
                zip: '',
                campaign_id: subscription.campaign_id,
                save_card: false,
                payment_type: paymentType // Explicit type passing
              },
              headers: {
                // Pass Service Role explicit auth if needed, but our patch allows empty/service-role
                Authorization: `Bearer ${supabaseServiceKey}`
              }
            }
          );

          if (paymentError || !paymentResult?.success) {
            console.error(`Payment failed for subscription ${subscription.id}:`, paymentError || paymentResult);

            results.push({
              subscription_id: subscription.id,
              status: 'payment_failed',
              error: paymentError?.message || paymentResult?.error || 'Payment processing failed',
              invoice_id: invoice.id, // Invoice was still created
              debug: paymentResult?.debug // Pass through debug info
            });

            // Proceed to update next billing date even if payment failed? 
            // Usually yes, because we invoiced them. They owe it now. 
          } else {
            results.push({
              subscription_id: subscription.id,
              status: 'success',
              invoice_id: invoice.id,
              amount: subscription.amount,
              processed_payment: true
            });
          }
        } else {
          // No payment method - Invoice generated successfully
          results.push({
            subscription_id: subscription.id,
            status: 'invoice_generated',
            invoice_id: invoice.id,
            amount: subscription.amount,
            note: 'No saved card - Invoice sent'
          });
        }

        // Calculate next billing date
        const currentDate = new Date(subscription.next_billing_date);
        let nextDate = new Date(currentDate);

        switch (subscription.frequency) {
          case 'monthly':
            nextDate.setMonth(nextDate.getMonth() + 1);
            break;
          case 'quarterly':
            nextDate.setMonth(nextDate.getMonth() + 3);
            break;
          case 'annual':
            nextDate.setFullYear(nextDate.getFullYear() + 1);
            break;
        }

        // Update subscription with next billing date
        await supabase
          .from('subscriptions')
          .update({
            next_billing_date: nextDate.toISOString().split('T')[0]
          })
          .eq('id', subscription.id);

        console.log(`Successfully processed subscription ${subscription.id}`);

        // Add final success result only if we didn't push one earlier (avoid dupes)
        // Actually, we pushed results in the if/else blocks above. So we are good.

      } catch (error) {
        console.error(`Error processing subscription ${subscription.id}:`, error);
        results.push({
          subscription_id: subscription.id,
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    console.log('Recurring billing processing complete');

    return new Response(
      JSON.stringify({
        success: true,
        processed: results.length,
        results
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('Error in process-recurring-billing:', error);
    const errorMessage = error instanceof Error ? error.message : 'Recurring billing processing failed';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
