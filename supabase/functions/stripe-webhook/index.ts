import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";

serve(async (req) => {
  const signature = req.headers.get('stripe-signature');

  if (!signature) {
    return new Response('Missing signature', { status: 400 });
  }

  try {
    const body = await req.text();
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Parse the event first to get processor_account_id
    const bodyJson = JSON.parse(body);
    const session = bodyJson.data?.object;
    const { invoice_id, person_id, shul_id, processor_account_id } = session?.metadata || {};

    if (!processor_account_id) {
      return new Response('Missing processor account ID', { status: 400 });
    }

    // Fetch processor credentials
    const credentialsResponse = await fetch(
      `${supabaseUrl}/rest/v1/rpc/decrypt_processor_credentials`,
      {
        method: 'POST',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_processor_account_id: processor_account_id }),
      }
    );

    const credentials = await credentialsResponse.json();
    
    if (!credentials || !credentials.stripe_secret_key || !credentials.stripe_webhook_secret) {
      return new Response('Invalid processor credentials', { status: 400 });
    }

    // Initialize Stripe with shul-specific credentials
    const stripe = new Stripe(credentials.stripe_secret_key, {
      apiVersion: '2023-10-16',
    });

    // Verify webhook signature with shul-specific secret
    const event = stripe.webhooks.constructEvent(body, signature, credentials.stripe_webhook_secret);

    if (event.type === 'checkout.session.completed') {
      const sessionData = event.data.object as Stripe.Checkout.Session;

      // Create payment record
      const paymentData = {
        shul_id,
        person_id,
        amount: sessionData.amount_total! / 100,
        payment_date: new Date().toISOString().split('T')[0],
        payment_method: 'card',
        status: 'completed',
        processor_transaction_id: sessionData.payment_intent as string,
        processor_account_id,
      };

      const paymentResponse = await fetch(`${supabaseUrl}/rest/v1/payments`, {
        method: 'POST',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
        body: JSON.stringify(paymentData),
      });

      const payments = await paymentResponse.json();
      const payment = payments[0];

      // Create payment application
      await fetch(`${supabaseUrl}/rest/v1/payment_applications`, {
        method: 'POST',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          payment_id: payment.id,
          invoice_id,
          amount: payment.amount,
        }),
      });

      // Get current invoice
      const invoiceResponse = await fetch(
        `${supabaseUrl}/rest/v1/invoices?id=eq.${invoice_id}&select=*`,
        {
          headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
          },
        }
      );
      const invoices = await invoiceResponse.json();
      const invoice = invoices[0];

      // Update invoice
      const newAmountPaid = (invoice.amount_paid || 0) + payment.amount;
      const newBalanceDue = (invoice.total_amount || 0) - newAmountPaid;
      const newStatus = newBalanceDue <= 0 ? 'paid' : newBalanceDue < invoice.total_amount ? 'partial' : invoice.status;

      await fetch(`${supabaseUrl}/rest/v1/invoices?id=eq.${invoice_id}`, {
        method: 'PATCH',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount_paid: newAmountPaid,
          balance_due: newBalanceDue,
          status: newStatus,
        }),
      });

      // Update member balance
      const personResponse = await fetch(
        `${supabaseUrl}/rest/v1/people?id=eq.${person_id}&select=balance`,
        {
          headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
          },
        }
      );
      const people = await personResponse.json();
      const person = people[0];

      const newBalance = (person.balance || 0) - payment.amount;

      await fetch(`${supabaseUrl}/rest/v1/people?id=eq.${person_id}`, {
        method: 'PATCH',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ balance: newBalance }),
      });
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 400,
      }
    );
  }
});
