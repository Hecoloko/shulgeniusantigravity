import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CSVData {
  people?: string;
  invoices?: string;
  invoice_items?: string;
  payments?: string;
  subscriptions?: string;
  kibbudim?: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('No authorization header');

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) throw new Error('Unauthorized');

    const { data: userData } = await supabase
      .from('users')
      .select('shul_id')
      .eq('id', user.id)
      .single();

    if (!userData?.shul_id) throw new Error('No shul associated with user');

    const { csvData } = await req.json() as { csvData: CSVData };
    const shulId = userData.shul_id;
    
    const results = {
      people: 0,
      campaigns: 0,
      items: 0,
      invoices: 0,
      invoice_items: 0,
      payments: 0,
      subscriptions: 0,
      errors: [] as string[]
    };

    // Helper function to parse CSV
    const parseCSV = (csv: string): any[] => {
      const lines = csv.split('\n').filter(line => line.trim());
      if (lines.length === 0) return [];
      
      const headers = lines[0].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
      const cleanHeaders = headers.map(h => h.replace(/^"|"$/g, '').trim());
      
      return lines.slice(1).map(line => {
        const values = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
        const obj: any = {};
        cleanHeaders.forEach((header, i) => {
          obj[header] = values[i]?.replace(/^"|"$/g, '').trim() || null;
        });
        return obj;
      });
    };

    // Helper to format phone numbers
    const formatPhone = (phone: string): string | null => {
      if (!phone) return null;
      return phone.replace(/[^0-9]/g, '').slice(-10);
    };

    // Helper to parse date
    const parseDate = (dateStr: string): string | null => {
      if (!dateStr || dateStr === '') return null;
      try {
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return null;
        return date.toISOString().split('T')[0];
      } catch {
        return null;
      }
    };

    // Helper to parse amount
    const parseAmount = (amount: string): number => {
      if (!amount) return 0;
      return parseFloat(amount.replace(/[^0-9.-]/g, '')) || 0;
    };

    // Import People
    if (csvData.people) {
      console.log('Importing people...');
      const peopleData = parseCSV(csvData.people);
      
      for (const person of peopleData) {
        try {
          const personPayload = {
            shul_id: shulId,
            first_name: person['First Name'] || person['Name']?.split(',')[1]?.trim() || 'Unknown',
            last_name: person['Last Name'] || person['Name']?.split(',')[0]?.trim() || 'Unknown',
            email: person['Email'] || null,
            phone: formatPhone(person['Phone']),
            mobile: formatPhone(person['Cell'] || person['Mobile']),
            address: person['Street address'] || person['Address'] || null,
            city: person['City'] || null,
            state: person['State'] || null,
            zip: person['Zip'] || null,
            hebrew_name: person['Hebrew Name'] || null,
            date_of_birth: parseDate(person['Date of Birth']),
            balance: parseAmount(person['Balance']),
            notes: person['Notes'] || null,
            metadata: {
              old_id: person['Id'],
              title: person['Title'],
              kohen_levi_yisroel: person['Kohen/Levi/Yisroel']
            }
          };

          // Check if person exists first
          let existingPerson = null;
          if (personPayload.email) {
            const { data } = await supabase
              .from('people')
              .select('id')
              .eq('shul_id', shulId)
              .eq('email', personPayload.email)
              .single();
            existingPerson = data;
          }

          let error = null;
          if (existingPerson) {
            // Update existing person
            const result = await supabase
              .from('people')
              .update(personPayload)
              .eq('id', existingPerson.id);
            error = result.error;
          } else {
            // Insert new person
            const result = await supabase
              .from('people')
              .insert(personPayload);
            error = result.error;
          }

          if (error) {
            results.errors.push(`Person ${person['Name']}: ${error.message}`);
          } else {
            results.people++;
          }
        } catch (error: any) {
          results.errors.push(`Person ${person['Name']}: ${error.message}`);
        }
      }
    }

    // Get or create campaigns
    const campaignMap = new Map<string, string>();
    const commonCampaigns = [
      'Membership',
      'New Building Campaign',
      'Uncategorized',
      'Aliyahs',
      'Avos Ubanim',
      'Yomim Noraim/Yom Tov',
      'General Donations'
    ];

    for (const campaignName of commonCampaigns) {
      let { data: campaign } = await supabase
        .from('campaigns')
        .select('id')
        .eq('shul_id', shulId)
        .eq('name', campaignName)
        .single();

      if (!campaign) {
        const { data: newCampaign } = await supabase
          .from('campaigns')
          .insert({
            shul_id: shulId,
            name: campaignName,
            is_active: true
          })
          .select('id')
          .single();

        if (newCampaign) {
          campaign = newCampaign;
          results.campaigns++;
        }
      }

      if (campaign) {
        campaignMap.set(campaignName, campaign.id);
      }
    }

    // Import Kibbudim as Items
    if (csvData.kibbudim) {
      console.log('Importing kibbudim...');
      const kibbudimData = parseCSV(csvData.kibbudim);
      
      const uniqueKibbudim = new Set<string>();
      kibbudimData.forEach(k => {
        if (k['Kibbud']) uniqueKibbudim.add(k['Kibbud']);
      });

      for (const kibbudName of uniqueKibbudim) {
        try {
          // Check if item exists
          const { data: existingItem } = await supabase
            .from('items')
            .select('id')
            .eq('shul_id', shulId)
            .eq('name', kibbudName)
            .single();

          let error = null;
          if (!existingItem) {
            const result = await supabase
              .from('items')
              .insert({
                shul_id: shulId,
                name: kibbudName,
                item_type: 'kibbud',
                is_active: true,
                campaign_id: campaignMap.get('Aliyahs') || null
              });
            error = result.error;
          }

          if (!error) {
            results.items++;
          }
        } catch (error: any) {
          console.error(`Error creating kibbud ${kibbudName}:`, error);
        }
      }
    }

    // Get all people for matching
    const { data: allPeople } = await supabase
      .from('people')
      .select('id, email, mobile, phone, first_name, last_name, metadata')
      .eq('shul_id', shulId);

    const findPerson = (email: string, mobile: string, firstName: string, lastName: string): string | null => {
      if (!allPeople) return null;
      
      // Try email match first
      if (email) {
        const match = allPeople.find(p => p.email?.toLowerCase() === email.toLowerCase());
        if (match) return match.id;
      }
      
      // Try mobile match
      if (mobile) {
        const cleanMobile = formatPhone(mobile);
        const match = allPeople.find(p => formatPhone(p.mobile || '') === cleanMobile);
        if (match) return match.id;
      }
      
      // Try name match
      if (firstName && lastName) {
        const match = allPeople.find(p => 
          p.first_name?.toLowerCase() === firstName.toLowerCase() &&
          p.last_name?.toLowerCase() === lastName.toLowerCase()
        );
        if (match) return match.id;
      }
      
      return null;
    };

    // Import Invoices
    if (csvData.invoices) {
      console.log('Importing invoices...');
      const invoicesData = parseCSV(csvData.invoices);
      
      for (const invoice of invoicesData) {
        try {
          const personId = findPerson(
            invoice['Email'],
            invoice['Cell'],
            invoice['First Name'],
            invoice['Last Name']
          );

          if (!personId) {
            results.errors.push(`Invoice ${invoice['Invoice Number']}: Person not found`);
            continue;
          }

          const campaignName = invoice['Campaign'] || 'Uncategorized';
          const campaignId = campaignMap.get(campaignName);

          const total = parseAmount(invoice['Total']);
          const balance = parseAmount(invoice['Balance']);
          const paid = invoice['Paid']?.toLowerCase() === 'true';

          const invoicePayload = {
            shul_id: shulId,
            person_id: personId,
            invoice_number: invoice['Invoice Number'],
            invoice_date: parseDate(invoice['Date']) || new Date().toISOString().split('T')[0],
            total_amount: total,
            subtotal: total,
            balance_due: balance,
            amount_paid: total - balance,
            status: paid ? 'paid' : (balance === total ? 'sent' : 'partial'),
            notes: invoice['Notes'] || null,
            metadata: {
              campaign: campaignName,
              tags: invoice['Tags']
            }
          };

          // Check if invoice exists
          const { data: existingInvoice } = await supabase
            .from('invoices')
            .select('id')
            .eq('shul_id', shulId)
            .eq('invoice_number', invoice['Invoice Number'])
            .single();

          let error = null;
          if (existingInvoice) {
            const result = await supabase
              .from('invoices')
              .update(invoicePayload)
              .eq('id', existingInvoice.id);
            error = result.error;
          } else {
            const result = await supabase
              .from('invoices')
              .insert(invoicePayload);
            error = result.error;
          }

          if (error) {
            results.errors.push(`Invoice ${invoice['Invoice Number']}: ${error.message}`);
          } else {
            results.invoices++;
          }
        } catch (error: any) {
          results.errors.push(`Invoice ${invoice['Invoice Number']}: ${error.message}`);
        }
      }
    }

    // Import Invoice Items
    if (csvData.invoice_items) {
      console.log('Importing invoice items...');
      const itemsData = parseCSV(csvData.invoice_items);
      
      for (const item of itemsData) {
        try {
          const invoiceNumber = item['For Invoice'];
          if (!invoiceNumber) continue;

          const { data: invoice } = await supabase
            .from('invoices')
            .select('id')
            .eq('shul_id', shulId)
            .eq('invoice_number', invoiceNumber)
            .single();

          if (!invoice) {
            results.errors.push(`Invoice item: Invoice ${invoiceNumber} not found`);
            continue;
          }

          const campaignName = item['Campaign'] || 'Uncategorized';
          const campaignId = campaignMap.get(campaignName);
          const total = parseAmount(item['Total']);

          const { error } = await supabase
            .from('invoice_items')
            .insert({
              invoice_id: invoice.id,
              description: item['Item'] || 'Item',
              unit_price: total,
              quantity: 1,
              total_amount: total,
              campaign_id: campaignId || null
            });

          if (error) {
            results.errors.push(`Invoice item for ${invoiceNumber}: ${error.message}`);
          } else {
            results.invoice_items++;
          }
        } catch (error: any) {
          results.errors.push(`Invoice item: ${error.message}`);
        }
      }
    }

    // Import Payments
    if (csvData.payments) {
      console.log('Importing payments...');
      const paymentsData = parseCSV(csvData.payments);
      
      for (const payment of paymentsData) {
        try {
          const invoiceNumber = payment['For Invoice'];
          if (!invoiceNumber) continue;

            // Handle multiple invoices (comma-separated)
            const invoiceNumbers = invoiceNumber.split(',').map((n: string) => n.trim());
          
          for (const invNum of invoiceNumbers) {
            const { data: invoice } = await supabase
              .from('invoices')
              .select('id, person_id')
              .eq('shul_id', shulId)
              .eq('invoice_number', invNum)
              .single();

            if (!invoice) continue;

            const amount = parseAmount(payment['Total']) / invoiceNumbers.length;
            const campaignName = payment['Campaigns'] || 'Uncategorized';
            const campaignId = campaignMap.get(campaignName);

            const paymentPayload = {
              shul_id: shulId,
              person_id: invoice.person_id,
              amount: amount,
              payment_date: parseDate(payment['Date']) || new Date().toISOString().split('T')[0],
              payment_method: payment['Type'] || 'Other',
              reference_number: payment['Payment Identifier'] || null,
              processor_transaction_id: payment['Id'] || null,
              campaign_id: campaignId || null,
              status: 'completed',
              notes: payment['Notes'] || null,
              metadata: {
                payment_method_last4: payment['Payment Method'],
                tags: payment['Tags']
              }
            };

            const { data: newPayment, error: paymentError } = await supabase
              .from('payments')
              .insert(paymentPayload)
              .select()
              .single();

            if (paymentError) {
              results.errors.push(`Payment ${payment['Id']}: ${paymentError.message}`);
            } else {
              results.payments++;

              // Create payment application
              await supabase
                .from('payment_applications')
                .insert({
                  payment_id: newPayment.id,
                  invoice_id: invoice.id,
                  amount: amount
                });
            }
          }
        } catch (error: any) {
          results.errors.push(`Payment ${payment['Id']}: ${error.message}`);
        }
      }
    }

    // Import Subscriptions
    if (csvData.subscriptions) {
      console.log('Importing subscriptions...');
      const subscriptionsData = parseCSV(csvData.subscriptions);
      
      for (const subscription of subscriptionsData) {
        try {
          const personId = findPerson(
            subscription['Email'],
            subscription['Mobile'],
            subscription['First Name'],
            subscription['Last Name']
          );

          if (!personId) {
            results.errors.push(`Subscription ${subscription['Id']}: Person not found`);
            continue;
          }

          const campaignName = subscription['Campaign'] || 'Membership';
          const campaignId = campaignMap.get(campaignName);

          if (!campaignId) {
            results.errors.push(`Subscription ${subscription['Id']}: Campaign not found`);
            continue;
          }

          const status = subscription['Status']?.toLowerCase() === 'true' ? 'active' : 'paused';

          const subscriptionPayload = {
            shul_id: shulId,
            person_id: personId,
            campaign_id: campaignId,
            subscription_name: `${subscription['First Name']} ${subscription['Last Name']} - ${campaignName}`,
            amount: parseAmount(subscription['Total']),
            frequency: subscription['Frequency']?.toLowerCase() || 'monthly',
            start_date: parseDate(subscription['Start date']) || new Date().toISOString().split('T')[0],
            end_date: parseDate(subscription['End date']),
            next_billing_date: parseDate(subscription['Next Run']),
            status: status as any,
            metadata: {
              old_subscription_id: subscription['Id'],
              type: subscription['Type'],
              processor_account: subscription['Processor account']
            }
          };

          const { error } = await supabase
            .from('subscriptions')
            .insert(subscriptionPayload);

          if (error) {
            results.errors.push(`Subscription ${subscription['Id']}: ${error.message}`);
          } else {
            results.subscriptions++;
          }
        } catch (error: any) {
          results.errors.push(`Subscription ${subscription['Id']}: ${error.message}`);
        }
      }
    }

    console.log('Import complete:', results);

    return new Response(
      JSON.stringify({ 
        success: true,
        results
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('Error in import-csv-data:', error);
    const errorMessage = error instanceof Error ? error.message : 'Internal server error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
