import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response(null, { headers: corsHeaders });
    }

    try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const supabase = createClient(supabaseUrl, supabaseServiceKey);

        const { token } = await req.json();

        if (!token) {
            throw new Error("Missing invoice token");
        }

        // 1. Get Invoice
        const { data: invoice, error: invError } = await supabase
            .from('invoices')
            .select('*')
            .eq('payment_token', token)
            .not('status', 'in', '("void","draft")') // Syntax might be wrong for 'in', using loop or filter
            .neq('status', 'void')
            .neq('status', 'draft')
            .single();

        if (invError || !invoice) {
            throw new Error("Invoice not found");
        }

        const { data: shul } = await supabase.from('shuls').select('name, slug, id, logo_url').eq('id', invoice.shul_id).single();

        // Get person name
        const { data: person } = await supabase.from('people').select('first_name, last_name').eq('id', invoice.person_id).single();
        const personName = person ? `${person.first_name} ${person.last_name}` : "Guest";

        // Get Items
        const { data: items } = await supabase.from('line_items').select('*').eq('invoice_id', invoice.id);

        // Determine Processor
        let processorAccountId = null;
        if (invoice.campaign_id) {
            const { data: cp } = await supabase.from('campaign_processors')
                .select('processor_account_id')
                .eq('campaign_id', invoice.campaign_id)
                .eq('is_primary', true)
                .maybeSingle();
            if (cp) processorAccountId = cp.processor_account_id;
        }

        if (!processorAccountId) {
            const { data: pa } = await supabase.from('processor_accounts')
                .select('id')
                .eq('shul_id', invoice.shul_id)
                .eq('is_active', true)
                .limit(1)
                .maybeSingle();
            if (pa) processorAccountId = pa.id;
        }

        let processorData = null;
        if (processorAccountId) {
            const { data: pa } = await supabase.from('processor_accounts')
                .select('id, account_name, settings, payment_processors(processor_type)')
                .eq('id', processorAccountId)
                .single();

            if (pa) {
                processorData = {
                    id: pa.id,
                    account_name: pa.account_name,
                    settings: pa.settings,
                    type: (pa.payment_processors as any)?.processor_type
                };
            }
        }

        const campaign = invoice.campaign_id ? await supabase.from('campaigns').select('name').eq('id', invoice.campaign_id).single() : { data: null };

        return new Response(
            JSON.stringify({
                invoice,
                shul: shul || {},
                person_name: personName,
                items: items || [],
                processor: processorData,
                campaign: campaign.data
            }),
            {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
                status: 200,
            }
        );

    } catch (error: any) {
        return new Response(
            JSON.stringify({ error: error.message }),
            {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
                status: 400,
            }
        );
    }
});
