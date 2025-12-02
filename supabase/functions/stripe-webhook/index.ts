import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') || '', {
  apiVersion: '2023-10-16',
});

serve(async (req) => {
  const signature = req.headers.get('stripe-signature');
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');

  if (!signature || !webhookSecret) {
    return new Response('Missing signature or webhook secret', { status: 400 });
  }

  try {
    const body = await req.text();
    const event = stripe.webhooks.constructEvent(body, signature, webhookSecret);

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const { invoice_id, person_id, shul_id } = session.metadata!;

      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

      // Create payment record
      const paymentData = {
        shul_id,
        person_id,
        amount: session.amount_total! / 100,
        payment_date: new Date().toISOString().split('T')[0],
        payment_method: 'card',
        status: 'completed',
        processor_transaction_id: session.payment_intent as string,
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
