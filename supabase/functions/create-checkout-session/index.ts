import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { invoiceId, processorAccountId } = await req.json();
    
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Fetch processor credentials from database
    const credentialsResponse = await fetch(
      `${supabaseUrl}/rest/v1/rpc/decrypt_processor_credentials`,
      {
        method: 'POST',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_processor_account_id: processorAccountId }),
      }
    );

    const credentials = await credentialsResponse.json();
    
    if (!credentials || !credentials.stripe_secret_key) {
      throw new Error('Invalid processor credentials');
    }

    const stripe = new Stripe(credentials.stripe_secret_key, {
      apiVersion: '2023-10-16',
    });

    // Fetch invoice details
    const invoiceResponse = await fetch(
      `${supabaseUrl}/rest/v1/invoices?id=eq.${invoiceId}&select=*,people:person_id(first_name,last_name,email)`,
      {
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
        },
      }
    );

    const invoices = await invoiceResponse.json();
    const invoice = invoices[0];

    if (!invoice) {
      throw new Error('Invoice not found');
    }

    // Fetch invoice items
    const itemsResponse = await fetch(
      `${supabaseUrl}/rest/v1/invoice_items?invoice_id=eq.${invoiceId}`,
      {
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
        },
      }
    );

    const items = await itemsResponse.json();

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: items.map((item: any) => ({
        price_data: {
          currency: 'usd',
          product_data: {
            name: item.description,
          },
          unit_amount: Math.round(item.unit_price * 100),
        },
        quantity: item.quantity || 1,
      })),
      mode: 'payment',
      success_url: `${req.headers.get('origin')}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${req.headers.get('origin')}/invoices`,
      customer_email: invoice.people.email,
      metadata: {
        invoice_id: invoiceId,
        person_id: invoice.person_id,
        shul_id: invoice.shul_id,
        processor_account_id: processorAccountId,
      },
    });

    return new Response(
      JSON.stringify({ url: session.url }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    );
  }
});
