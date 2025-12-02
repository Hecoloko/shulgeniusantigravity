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
            first_name: person['First Name'] || 'Unknown',
            last_name: person['Last Name'] || 'Unknown',
            email: person['Email'] || null,
            phone: formatPhone(person['Phone']),
            mobile: formatPhone(person['Phone']), // Using Phone for mobile as well
            address: person['Street address'] || null,
            city: person['City'] || null,
            state: person['State'] || null,
            zip: person['Zip'] || null,
            country: person['Country'] || null,
            hebrew_name: person['Hebrew Name'] || null,
            date_of_birth: parseDate(person['Date of Birth']),
            balance: parseAmount(person['Balance']),
            notes: null,
            metadata: {
              old_id: person['ID'],
              hebrew_last_name: person['Hebrew Last Name'],
              kohen_levi_yisroel: person['Kohen/Levi/Yisroel'],
              tags: person['Tags'],
              subscriptions: person['Subscriptions'],
              last_donation: person['Last donation'],
              last_donation_date: person['Last donation date'],
              last_login: person['Last login'],
              address_line_2: person['Address Line 2']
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

    // Import Kibbudim records (not as items, but as invoice line items for historical tracking)
    if (csvData.kibbudim) {
      console.log('Importing kibbudim records...');
      const kibbudimData = parseCSV(csvData.kibbudim);
      
      for (const kibbud of kibbudimData) {
        try {
          // This is historical data - we'll store it as metadata for now
          // In future, this could be linked to actual invoices or stored in a dedicated table
          console.log(`Processing kibbud: ${kibbud['Kibbud']} for ${kibbud['Member']}`);
          
          // Optional: Create items for unique kibbudim types
          const kibbudName = kibbud['Kibbud'];
          if (kibbudName) {
            const { data: existingItem } = await supabase
              .from('items')
              .select('id')
              .eq('shul_id', shulId)
              .eq('name', kibbudName)
              .single();

            if (!existingItem) {
              await supabase
                .from('items')
                .insert({
                  shul_id: shulId,
                  name: kibbudName,
                  item_type: 'kibbud',
                  price: parseAmount(kibbud['Price']),
                  is_active: true,
                  campaign_id: campaignMap.get('Aliyahs') || campaignMap.get('Kibbudim') || null,
                  metadata: {
                    kibbud_tag: kibbud['Kibbud tag']
                  }
                });
              results.items++;
            }
          }
        } catch (error: any) {
          console.error(`Error processing kibbud:`, error);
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
          // Find person by ID from metadata or by name
          let personId = null;
          
          // Try to find by person name
          if (invoice['Person'] && allPeople) {
            const personName = invoice['Person'];
            const nameParts = personName.split(' ');
            if (nameParts.length >= 2) {
              const firstName = nameParts[0];
              const lastName = nameParts.slice(1).join(' ');
              const match = allPeople.find(p => 
                p.first_name?.toLowerCase() === firstName.toLowerCase() &&
                p.last_name?.toLowerCase() === lastName.toLowerCase()
              );
              if (match) personId = match.id;
            }
          }

          if (!personId) {
            results.errors.push(`Invoice ${invoice['Invoice Number']}: Person "${invoice['Person']}" not found`);
            continue;
          }

          const campaignName = invoice['Campaign'] || 'Uncategorized';
          const campaignId = campaignMap.get(campaignName);

          const amount = parseAmount(invoice['Amount']);
          const balance = parseAmount(invoice['Balance']);
          const status = invoice['Status']?.toLowerCase() || 'draft';

          const invoicePayload = {
            shul_id: shulId,
            person_id: personId,
            invoice_number: invoice['Invoice Number'],
            invoice_date: parseDate(invoice['Created']) || new Date().toISOString().split('T')[0],
            due_date: parseDate(invoice['Due Date']),
            total_amount: amount,
            subtotal: amount,
            balance_due: balance,
            amount_paid: amount - balance,
            status: status as any,
            notes: invoice['Notes'] || null,
            metadata: {
              campaign: campaignName,
              payment_link: invoice['Payment Link'],
              date_paid: invoice['Date Paid']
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
          const invoiceNumber = item['Invoice'];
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
          const amount = parseAmount(item['Amount']);
          const quantity = parseFloat(item['Quantity']) || 1;
          const price = parseAmount(item['Price']);
          const discount = parseAmount(item['Discount']);
          const tax = parseAmount(item['Tax']);
          const subtotal = parseAmount(item['Subtotal']);

          const { error } = await supabase
            .from('invoice_items')
            .insert({
              invoice_id: invoice.id,
              description: item['Item'] || 'Item',
              unit_price: price,
              quantity: quantity,
              total_amount: subtotal,
              tax_rate: tax > 0 ? (tax / subtotal) * 100 : 0,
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
          // Find person by name
          let personId = null;
          if (payment['Person'] && allPeople) {
            const personName = payment['Person'];
            const nameParts = personName.split(' ');
            if (nameParts.length >= 2) {
              const firstName = nameParts[0];
              const lastName = nameParts.slice(1).join(' ');
              const match = allPeople.find(p => 
                p.first_name?.toLowerCase() === firstName.toLowerCase() &&
                p.last_name?.toLowerCase() === lastName.toLowerCase()
              );
              if (match) personId = match.id;
            }
          }

          if (!personId) {
            results.errors.push(`Payment: Person "${payment['Person']}" not found`);
            continue;
          }

          const invoiceNumber = payment['Invoice'];
          let invoiceId = null;
          
          if (invoiceNumber) {
            const { data: invoice } = await supabase
              .from('invoices')
              .select('id')
              .eq('shul_id', shulId)
              .eq('invoice_number', invoiceNumber)
              .single();
            
            if (invoice) invoiceId = invoice.id;
          }

          const amount = parseAmount(payment['Amount']);
          const campaignName = payment['Campaign'] || 'Uncategorized';
          const campaignId = campaignMap.get(campaignName);

          const paymentPayload = {
            shul_id: shulId,
            person_id: personId,
            amount: amount,
            payment_date: parseDate(payment['Date']) || new Date().toISOString().split('T')[0],
            payment_method: payment['Payment Method'] || 'Other',
            reference_number: payment['Transaction ID'] || null,
            processor_transaction_id: payment['Transaction ID'] || null,
            campaign_id: campaignId || null,
            status: 'completed' as any,
            notes: payment['Note'] || null,
            metadata: {
              balance_before: payment['Balance Before'],
              balance_after: payment['Balance After'],
              payment_processor: payment['Payment Processor'],
              raw_response: payment['Raw Response']
            }
          };

          const { data: newPayment, error: paymentError } = await supabase
            .from('payments')
            .insert(paymentPayload)
            .select()
            .single();

          if (paymentError) {
            results.errors.push(`Payment: ${paymentError.message}`);
          } else {
            results.payments++;

            // Create payment application if invoice exists
            if (invoiceId) {
              await supabase
                .from('payment_applications')
                .insert({
                  payment_id: newPayment.id,
                  invoice_id: invoiceId,
                  amount: amount
                });
            }
          }
        } catch (error: any) {
          results.errors.push(`Payment: ${error.message}`);
        }
      }
    }

    // Import Subscriptions (as Items/Products)
    if (csvData.subscriptions) {
      console.log('Importing subscription types as items...');
      const subscriptionsData = parseCSV(csvData.subscriptions);
      
      for (const subscription of subscriptionsData) {
        try {
          const subscriptionName = subscription['Subscription'];
          if (!subscriptionName) continue;

          // Check if item already exists
          const { data: existingItem } = await supabase
            .from('items')
            .select('id')
            .eq('shul_id', shulId)
            .eq('name', subscriptionName)
            .single();

          if (!existingItem) {
            const price = parseAmount(subscription['Price']);
            const isActive = subscription['Active']?.toLowerCase() === 'true';
            const isHidden = subscription['Hidden']?.toLowerCase() === 'true';

            const { error } = await supabase
              .from('items')
              .insert({
                shul_id: shulId,
                name: subscriptionName,
                price: price,
                item_type: 'subscription',
                is_active: isActive && !isHidden,
                description: subscription['Description'] || null,
                campaign_id: campaignMap.get('Membership') || null,
                metadata: {
                  recurring_period: subscription['Recurring period'],
                  auto_renew: subscription['Auto Renew'],
                  default: subscription['Default'],
                  group: subscription['Group'],
                  sort: subscription['Sort']
                }
              });

            if (error) {
              results.errors.push(`Subscription item ${subscriptionName}: ${error.message}`);
            } else {
              results.items++;
            }
          }
        } catch (error: any) {
          results.errors.push(`Subscription item: ${error.message}`);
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
