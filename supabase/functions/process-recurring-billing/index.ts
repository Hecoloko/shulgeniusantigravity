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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log('Starting recurring billing processor...');

    // Get today's date
    const today = new Date().toISOString().split('T')[0];

    // Find all active subscriptions due for billing today or earlier
    const { data: dueSubscriptions, error: subsError } = await supabase
      .from('subscriptions')
      .select(`
        *,
        person:people(id, first_name, last_name, email, balance),
        campaign:campaigns(id, name)
      `)
      .eq('status', 'active')
      .lte('next_billing_date', today);

    if (subsError) throw subsError;

    console.log(`Found ${dueSubscriptions?.length || 0} subscriptions due for billing`);

    const results = [];

    for (const subscription of dueSubscriptions || []) {
      try {
        console.log(`Processing subscription ${subscription.id} for ${subscription.person?.first_name} ${subscription.person?.last_name}`);

        // Check if subscription has saved payment method
        const savedCard = subscription.metadata?.saved_card;
        
        if (!savedCard || !savedCard.token) {
          console.log(`Skipping subscription ${subscription.id} - no saved payment method`);
          results.push({
            subscription_id: subscription.id,
            status: 'skipped',
            reason: 'No saved payment method'
          });
          continue;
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
            subtotal: subscription.amount,
            tax_amount: 0,
            total_amount: subscription.amount,
            amount_paid: 0,
            balance_due: subscription.amount,
            notes: `Auto-generated from subscription: ${subscription.subscription_name}`,
            metadata: {
              subscription_id: subscription.id,
              campaign_id: subscription.campaign_id,
              auto_billing: true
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

        // Process payment using saved card token
        const { data: paymentResult, error: paymentError } = await supabase.functions.invoke(
          'process-cardknox-payment',
          {
            body: {
              invoice_id: invoice.id,
              amount: subscription.amount,
              processor_account_id: subscription.processor_account_id,
              payment_token: savedCard.token,
              name: `${subscription.person?.first_name} ${subscription.person?.last_name}`,
              zip: '', // Stored card doesn't need zip again
              campaign_id: subscription.campaign_id,
              save_card: false // Already saved
            }
          }
        );

        if (paymentError || !paymentResult?.success) {
          console.error(`Payment failed for subscription ${subscription.id}:`, paymentError || paymentResult);
          
          results.push({
            subscription_id: subscription.id,
            status: 'payment_failed',
            error: paymentError?.message || paymentResult?.error || 'Payment processing failed'
          });
          continue;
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
        
        results.push({
          subscription_id: subscription.id,
          status: 'success',
          invoice_id: invoice.id,
          amount: subscription.amount,
          next_billing_date: nextDate.toISOString().split('T')[0]
        });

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
