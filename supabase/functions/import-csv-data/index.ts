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
  line_items?: string;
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
      kibbudim: 0,
      errors: [] as string[]
    };

    // Enhanced CSV parser that handles quoted fields with commas
    const parseCSV = (csv: string): any[] => {
      const lines = csv.split('\n').filter(line => line.trim());
      if (lines.length === 0) return [];
      
      const parseCSVLine = (line: string): string[] => {
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          const nextChar = line[i + 1];
          
          if (char === '"') {
            if (inQuotes && nextChar === '"') {
              current += '"';
              i++; // Skip next quote
            } else {
              inQuotes = !inQuotes;
            }
          } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
          } else {
            current += char;
          }
        }
        result.push(current.trim());
        return result;
      };
      
      const headers = parseCSVLine(lines[0]);
      
      return lines.slice(1).map(line => {
        const values = parseCSVLine(line);
        const obj: any = {};
        headers.forEach((header, i) => {
          obj[header] = values[i] || null;
        });
        return obj;
      });
    };

    // Helper functions
    const formatPhone = (phone: string): string | null => {
      if (!phone) return null;
      return phone.replace(/[^0-9]/g, '').slice(-10);
    };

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
            mobile: formatPhone(person['Cell'] || person['Mobile']),
            address: person['Street address'] || null,
            city: person['City'] || null,
            state: person['State'] || null,
            zip: person['Zip'] || null,
            country: person['Country'] || null,
            hebrew_name: person['Hebrew Name'] || null,
            date_of_birth: parseDate(person['Date of Birth']),
            balance: parseAmount(person['Balance']),
            notes: person['Notes'] || null,
            metadata: {
              id: person['Id'] || person['ID'],
              name: person['Name'],
              title: person['Title'],
              spouse_title: person['Spouse Title'],
              spouse_first_name: person['Spouse First Name'],
              spouse_last_name: person['Spouse Last Name'],
              company: person['Company'],
              sms_enabled: person['SMS Enabled'],
              gender: person['Gender'],
              address_line_2: person['Address Line 2'],
              hebrew_last_name: person['Hebrew Last Name'],
              kohen_levi_yisroel: person['Kohen/Levi/Yisroel'],
              tags: person['Tags'],
              subscriptions: person['Subscriptions'],
              last_donation: person['Last donation'],
              last_donation_date: person['Last donation date'],
              last_login: person['Last login']
            }
          };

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
            const result = await supabase
              .from('people')
              .update(personPayload)
              .eq('id', existingPerson.id);
            error = result.error;
          } else {
            const result = await supabase
              .from('people')
              .insert(personPayload);
            error = result.error;
          }

          if (error) {
            results.errors.push(`Person ${person['First Name']} ${person['Last Name']}: ${error.message}`);
          } else {
            results.people++;
          }
        } catch (error: any) {
          results.errors.push(`Person: ${error.message}`);
        }
      }
    }

    // Get or create campaigns
    const campaignMap = new Map<string, string>();
    const commonCampaigns = ['Membership', 'Building Fund', 'Uncategorized', 'Aliyahs', 'Kibbudim', 'General Donations'];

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
          .insert({ shul_id: shulId, name: campaignName, is_active: true })
          .select('id')
          .single();
        if (newCampaign) {
          campaign = newCampaign;
          results.campaigns++;
        }
      }

      if (campaign) campaignMap.set(campaignName, campaign.id);
    }

    // Get all people for matching
    const { data: allPeople } = await supabase
      .from('people')
      .select('id, email, mobile, phone, first_name, last_name')
      .eq('shul_id', shulId);

    const findPerson = (email: string, firstName: string, lastName: string, phone: string): string | null => {
      if (!allPeople) return null;
      
      if (email) {
        const match = allPeople.find(p => p.email?.toLowerCase() === email.toLowerCase());
        if (match) return match.id;
      }
      
      if (phone) {
        const cleanPhone = formatPhone(phone);
        const match = allPeople.find(p => formatPhone(p.mobile || p.phone || '') === cleanPhone);
        if (match) return match.id;
      }
      
      if (firstName && lastName) {
        const match = allPeople.find(p => 
          p.first_name?.toLowerCase() === firstName.toLowerCase() &&
          p.last_name?.toLowerCase() === lastName.toLowerCase()
        );
        if (match) return match.id;
      }
      
      return null;
    };

    // Import Line Items (Products)
    if (csvData.line_items) {
      console.log('Importing line items/products...');
      const lineItemsData = parseCSV(csvData.line_items);
      
      for (const item of lineItemsData) {
        try {
          const campaignName = item['Default Campaign'];
          const campaignId = campaignName ? campaignMap.get(campaignName) : null;

          const itemPayload = {
            shul_id: shulId,
            name: item['Name'],
            description: item['Hebrew Description'] || null,
            is_active: item['Active']?.toLowerCase() === 'true',
            item_type: item['Kibbud']?.toLowerCase() === 'true' ? 'kibbud' : 'general',
            campaign_id: campaignId,
            metadata: {
              hebrew_description: item['Hebrew Description'],
              kibbud: item['Kibbud']
            }
          };

          const { data: existing } = await supabase
            .from('items')
            .select('id')
            .eq('shul_id', shulId)
            .eq('name', item['Name'])
            .single();

          let error = null;
          if (existing) {
            const result = await supabase.from('items').update(itemPayload).eq('id', existing.id);
            error = result.error;
          } else {
            const result = await supabase.from('items').insert(itemPayload);
            error = result.error;
          }

          if (error) {
            results.errors.push(`Item ${item['Name']}: ${error.message}`);
          } else {
            results.items++;
          }
        } catch (error: any) {
          results.errors.push(`Item: ${error.message}`);
        }
      }
    }

    // Import Kibbudim
    if (csvData.kibbudim) {
      console.log('Importing kibbudim...');
      const kibbudimData = parseCSV(csvData.kibbudim);
      
      for (const kibbud of kibbudimData) {
        try {
          const kibbudName = kibbud['Kibbud'];
          if (kibbudName) {
            const { data: existingItem } = await supabase
              .from('items')
              .select('id')
              .eq('shul_id', shulId)
              .eq('name', kibbudName)
              .eq('item_type', 'kibbud')
              .single();

            if (!existingItem) {
              await supabase.from('items').insert({
                shul_id: shulId,
                name: kibbudName,
                item_type: 'kibbud',
                price: parseAmount(kibbud['Price']),
                is_active: true,
                campaign_id: campaignMap.get('Aliyahs') || campaignMap.get('Kibbudim'),
                metadata: { kibbud_tag: kibbud['Kibbud tag'] }
              });
              results.kibbudim++;
            }
          }
        } catch (error: any) {
          console.error('Error importing kibbud:', error);
        }
      }
    }

    // Import Invoices
    if (csvData.invoices) {
      console.log('Importing invoices...');
      const invoicesData = parseCSV(csvData.invoices);
      
      for (const invoice of invoicesData) {
        try {
          const personId = findPerson(
            invoice['Email'],
            invoice['First Name'] || invoice['Name']?.split(' ')[0],
            invoice['Last Name'] || invoice['Name']?.split(' ').slice(1).join(' '),
            invoice['Phone'] || invoice['Cell']
          );

          if (!personId) {
            results.errors.push(`Invoice ${invoice['Invoice Number']}: Person not found`);
            continue;
          }

          const campaignName = invoice['Campaign'] || 'Uncategorized';
          const campaignId = campaignMap.get(campaignName);
          const amount = parseAmount(invoice['Total'] || invoice['Amount']);
          const balance = parseAmount(invoice['Balance']);

          const invoicePayload = {
            shul_id: shulId,
            person_id: personId,
            invoice_number: invoice['Invoice Number'],
            invoice_date: parseDate(invoice['Created'] || invoice['Date']) || new Date().toISOString().split('T')[0],
            due_date: parseDate(invoice['Due Date']),
            total_amount: amount,
            subtotal: amount,
            balance_due: balance,
            amount_paid: amount - balance,
            status: (balance === 0 ? 'paid' : invoice['Status']?.toLowerCase() || 'sent') as any,
            notes: invoice['Notes'],
            metadata: {
              campaign: campaignName,
              tags: invoice['Tags'],
              payment_link: invoice['Payment Link'],
              date_paid: invoice['Date Paid']
            }
          };

          const { data: existing } = await supabase
            .from('invoices')
            .select('id')
            .eq('shul_id', shulId)
            .eq('invoice_number', invoice['Invoice Number'])
            .single();

          let error = null;
          if (existing) {
            const result = await supabase.from('invoices').update(invoicePayload).eq('id', existing.id);
            error = result.error;
          } else {
            const result = await supabase.from('invoices').insert(invoicePayload);
            error = result.error;
          }

          if (error) {
            results.errors.push(`Invoice ${invoice['Invoice Number']}: ${error.message}`);
          } else {
            results.invoices++;
          }
        } catch (error: any) {
          results.errors.push(`Invoice: ${error.message}`);
        }
      }
    }

    // Import Invoice Line Items
    if (csvData.invoice_items) {
      console.log('Importing invoice line items...');
      const itemsData = parseCSV(csvData.invoice_items);
      
      for (const item of itemsData) {
        try {
          const { data: invoice } = await supabase
            .from('invoices')
            .select('id')
            .eq('shul_id', shulId)
            .eq('invoice_number', item['For Invoice'] || item['Invoice'])
            .single();

          if (!invoice) {
            results.errors.push(`Line item: Invoice not found`);
            continue;
          }

          const campaignName = item['Campaign'];
          const campaignId = campaignName ? campaignMap.get(campaignName) : null;

          await supabase.from('invoice_items').insert({
            invoice_id: invoice.id,
            description: item['Item'] || item['Notes'] || '',
            unit_price: parseAmount(item['Price']),
            quantity: parseFloat(item['Quantity']) || 1,
            total_amount: parseAmount(item['Total'] || item['Amount']),
            tax_rate: 0,
            campaign_id: campaignId,
            metadata: {
              parsha_chodesh: item['Parsha / Chodesh'] || item['Parsha/ Chodesh'],
              date: item['Date'],
              name: item['Name'],
              tags: item['Tags']
            }
          });

          results.invoice_items++;
        } catch (error: any) {
          results.errors.push(`Invoice line item: ${error.message}`);
        }
      }
    }

    // Import Payments
    if (csvData.payments) {
      console.log('Importing payments...');
      const paymentsData = parseCSV(csvData.payments);
      
      for (const payment of paymentsData) {
        try {
          const personId = findPerson(
            payment['Email'],
            payment['Name']?.split(' ')[0],
            payment['Name']?.split(' ').slice(1).join(' '),
            payment['Phone'] || payment['Mobile']
          );

          if (!personId) {
            results.errors.push(`Payment: Person not found`);
            continue;
          }

          const campaignName = payment['Campaign'] || payment['Campaigns'];
          const campaignId = campaignName ? campaignMap.get(campaignName) : null;
          
          let invoiceId = null;
          if (payment['Invoice']) {
            const { data: invoice } = await supabase
              .from('invoices')
              .select('id')
              .eq('shul_id', shulId)
              .eq('invoice_number', payment['Invoice'])
              .single();
            invoiceId = invoice?.id;
          }

          const paymentPayload = {
            shul_id: shulId,
            person_id: personId,
            amount: parseAmount(payment['Total'] || payment['Amount']),
            payment_date: parseDate(payment['Date']) || new Date().toISOString().split('T')[0],
            payment_method: payment['Payment Method'] || payment['Type'] || 'other',
            processor_transaction_id: payment['Payment Identifier'] || payment['Transaction ID'],
            campaign_id: campaignId,
            status: 'completed' as any,
            notes: payment['Note'] || payment['Notes'],
            metadata: {
              id: payment['Id'],
              type: payment['Type'],
              for_invoice: payment['For Invoice'],
              subscription: payment['Subscription'],
              tags: payment['Tags'],
              sent_to_quickbooks: payment['Sent to Quickbooks'],
              convenience_fee: payment['Convenience Fee'],
              person_notes: payment['Person notes'],
              processor_account: payment['Processor account'],
              balance_before: payment['Balance Before'],
              balance_after: payment['Balance After'],
              raw_response: payment['Raw Response']
            }
          };

          const { data: newPayment, error } = await supabase
            .from('payments')
            .insert(paymentPayload)
            .select()
            .single();

          if (error) {
            results.errors.push(`Payment: ${error.message}`);
          } else {
            results.payments++;
            
            if (invoiceId && newPayment) {
              await supabase.from('payment_applications').insert({
                payment_id: newPayment.id,
                invoice_id: invoiceId,
                amount: paymentPayload.amount
              });
            }
          }
        } catch (error: any) {
          results.errors.push(`Payment: ${error.message}`);
        }
      }
    }

    // Import Subscriptions
    if (csvData.subscriptions) {
      console.log('Importing subscriptions...');
      const subscriptionsData = parseCSV(csvData.subscriptions);
      
      for (const sub of subscriptionsData) {
        try {
          const personId = findPerson(
            sub['Email'],
            sub['First Name'],
            sub['Last Name'],
            sub['Phone'] || sub['Mobile']
          );

          if (!personId) {
            results.errors.push(`Subscription: Person not found`);
            continue;
          }

          const campaignName = sub['Campaign'];
          const campaignId = campaignName ? campaignMap.get(campaignName) : null;

          if (!campaignId) {
            results.errors.push(`Subscription: Campaign not found`);
            continue;
          }

          await supabase.from('subscriptions').insert({
            shul_id: shulId,
            person_id: personId,
            campaign_id: campaignId,
            subscription_name: sub['Name'] || sub['Type'] || 'Subscription',
            amount: parseAmount(sub['Total'] || sub['Convenience Fee']),
            frequency: sub['Frequency']?.toLowerCase() || 'monthly',
            status: sub['Status']?.toLowerCase() || 'active',
            start_date: parseDate(sub['Start date']) || new Date().toISOString().split('T')[0],
            end_date: parseDate(sub['End date']),
            next_billing_date: parseDate(sub['Next Run']),
            metadata: {
              id: sub['Id'] || sub['person Id'],
              tags: sub['Tags'],
              convenience_fee: sub['Convenience Fee'],
              installments_paid: sub['Installments Paid'],
              number_of_installments: sub['Number of Installments'],
              processor_account: sub['Processor account']
            }
          });

          results.subscriptions++;
        } catch (error: any) {
          results.errors.push(`Subscription: ${error.message}`);
        }
      }
    }

    console.log('Import complete:', results);

    return new Response(
      JSON.stringify({ success: true, results }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );

  } catch (error) {
    console.error('Error in import-csv-data:', error);
    const errorMessage = error instanceof Error ? error.message : 'Internal server error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
