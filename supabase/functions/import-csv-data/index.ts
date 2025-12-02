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
      subscription_templates: 0,
      invoices: 0,
      invoice_items: 0,
      payments: 0,
      subscriptions: 0,
      kibbud_types: 0,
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
              i++;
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
            legacy_id: person['Id'] || person['ID'],
            legacy_name: person['Name'],
            title: person['Title'],
            first_name: person['First Name'] || 'Unknown',
            last_name: person['Last Name'] || 'Unknown',
            spouse_title: person['Spouse Title'],
            spouse_first_name: person['Spouse First Name'],
            spouse_last_name: person['Spouse Last Name'],
            email: person['Email'] || null,
            phone: formatPhone(person['Phone']),
            cell: formatPhone(person['Cell']),
            mobile: formatPhone(person['Cell'] || person['Mobile']),
            company: person['Company'],
            notes: person['Notes'],
            sms_enabled: person['SMS Enabled']?.toLowerCase() === 'true',
            gender: person['Gender'],
            address: person['Address'] || person['Street address'],
            street_address: person['Street address'],
            address_line_2: person['Address Line 2'],
            city: person['City'],
            state: person['State'],
            zip: person['Zip'],
            country: person['Country'],
            date_of_birth: parseDate(person['Date of Birth']),
            hebrew_name: person['Hebrew Name'],
            hebrew_last_name: person['Hebrew Last Name'],
            kohen_levi_yisroel: person['Kohen/Levi/Yisroel'],
            tags_raw: person['Tags'],
            subscriptions_raw: person['Subscriptions'],
            balance: parseAmount(person['Balance']),
            last_donation: parseAmount(person['Last donation']),
            last_donation_date: parseDate(person['Last donation date']),
            last_login: parseDate(person['Last login'])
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
          .insert({ 
            shul_id: shulId, 
            name: campaignName, 
            legacy_name: campaignName,
            is_active: true 
          })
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
      .select('id, email, mobile, cell, phone, first_name, last_name, legacy_id')
      .eq('shul_id', shulId);

    const findPerson = (email: string, firstName: string, lastName: string, phone: string, legacyId?: string): string | null => {
      if (!allPeople) return null;
      
      if (legacyId) {
        const match = allPeople.find(p => p.legacy_id === legacyId);
        if (match) return match.id;
      }
      
      if (email) {
        const match = allPeople.find(p => p.email?.toLowerCase() === email.toLowerCase());
        if (match) return match.id;
      }
      
      if (phone) {
        const cleanPhone = formatPhone(phone);
        const match = allPeople.find(p => formatPhone(p.mobile || p.cell || p.phone || '') === cleanPhone);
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
          const isKibbud = item['Kibbud']?.toLowerCase() === 'true';

          const itemPayload = {
            shul_id: shulId,
            name: item['Name'],
            legacy_name: item['Name'],
            description: item['Hebrew Description'] || null,
            hebrew_description: item['Hebrew Description'],
            is_active: item['Active']?.toLowerCase() === 'true',
            item_type: isKibbud ? 'kibbud' : 'general',
            is_kibbud: isKibbud,
            campaign_id: campaignId,
            default_campaign_id: campaignId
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

    // Import Subscription Templates (from Shul Subscriptions CSV - these are product templates, not person subscriptions)
    if (csvData.subscriptions) {
      console.log('Importing subscription templates...');
      const subscriptionsData = parseCSV(csvData.subscriptions);
      
      // Check if this looks like subscription templates or person subscriptions
      const firstRow = subscriptionsData[0];
      const isTemplate = firstRow && firstRow['Subscription'] && !firstRow['person Id'];
      
      if (isTemplate) {
        for (const sub of subscriptionsData) {
          try {
            const templatePayload = {
              shul_id: shulId,
              name: sub['Subscription'],
              legacy_name: sub['Subscription'],
              price: parseAmount(sub['Price']),
              recurring_period: sub['Recurring period'],
              active: sub['Active']?.toLowerCase() === 'true',
              auto_renew: sub['Auto Renew']?.toLowerCase() === 'true',
              is_default: sub['Default']?.toLowerCase() === 'true',
              group: sub['Group'],
              description: sub['Description'],
              hidden: sub['Hidden']?.toLowerCase() === 'true',
              sort_order: parseInt(sub['Sort']) || null
            };

            const { data: existing } = await supabase
              .from('subscription_templates')
              .select('id')
              .eq('shul_id', shulId)
              .eq('name', sub['Subscription'])
              .single();

            let error = null;
            if (existing) {
              const result = await supabase.from('subscription_templates').update(templatePayload).eq('id', existing.id);
              error = result.error;
            } else {
              const result = await supabase.from('subscription_templates').insert(templatePayload);
              error = result.error;
            }

            if (error) {
              results.errors.push(`Subscription template ${sub['Subscription']}: ${error.message}`);
            } else {
              results.subscription_templates++;
            }
          } catch (error: any) {
            results.errors.push(`Subscription template: ${error.message}`);
          }
        }
      } else {
        // These are person subscriptions
        for (const sub of subscriptionsData) {
          try {
            const personId = findPerson(
              sub['Email'],
              sub['First Name'],
              sub['Last Name'],
              sub['Phone'] || sub['Mobile'],
              sub['person Id']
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
              legacy_subscription_id: sub['Id'],
              legacy_person_id: sub['person Id'],
              legacy_name: sub['Name'],
              legacy_first_name: sub['First Name'],
              legacy_last_name: sub['Last Name'],
              legacy_email: sub['Email'],
              subscription_name: sub['Name'] || sub['Type'] || 'Subscription',
              type: sub['Type'],
              frequency: sub['Frequency']?.toLowerCase() || 'monthly',
              status: sub['Status']?.toLowerCase() || 'active',
              installments_paid: parseInt(sub['Installments Paid']) || null,
              number_of_installments: parseInt(sub['Number of Installments']) || null,
              legacy_campaign: sub['Campaign'],
              legacy_tags: sub['Tags'],
              convenience_fee: parseAmount(sub['Convenience Fee']),
              amount: parseAmount(sub['Total']),
              total_amount: parseAmount(sub['Total']),
              start_date: parseDate(sub['Start date']) || new Date().toISOString().split('T')[0],
              end_date: parseDate(sub['End date']),
              next_billing_date: parseDate(sub['Next Run']),
              created_updated_on: parseDate(sub['Created/ Updated on']),
              legacy_phone: sub['Phone'],
              legacy_mobile: sub['Mobile'],
              legacy_processor_account: sub['Processor account']
            });

            results.subscriptions++;
          } catch (error: any) {
            results.errors.push(`Subscription: ${error.message}`);
          }
        }
      }
    }

    // Import Kibbudim & Create Kibbud Types
    if (csvData.kibbudim) {
      console.log('Importing kibbudim...');
      const kibbudimData = parseCSV(csvData.kibbudim);
      
      for (const kibbud of kibbudimData) {
        try {
          const kibbudName = kibbud['Kibbud'];
          const memberName = kibbud['Member'];
          const boughtByName = kibbud['Bought by'];
          
          // Create kibbud type if it doesn't exist
          let kibbudTypeId = null;
          if (kibbudName) {
            const { data: existingType } = await supabase
              .from('kibbud_types')
              .select('id')
              .eq('shul_id', shulId)
              .eq('name', kibbudName)
              .single();

            if (existingType) {
              kibbudTypeId = existingType.id;
            } else {
              const { data: newType } = await supabase
                .from('kibbud_types')
                .insert({
                  shul_id: shulId,
                  name: kibbudName,
                  default_campaign_id: campaignMap.get('Aliyahs') || campaignMap.get('Kibbudim'),
                  default_price: parseAmount(kibbud['Price']),
                  kibbud_tag: kibbud['Kibbud tag']
                })
                .select('id')
                .single();
              
              if (newType) {
                kibbudTypeId = newType.id;
                results.kibbud_types++;
              }
            }
          }

          // Find member
          let memberId = null;
          if (memberName) {
            const [firstName, ...lastNameParts] = memberName.split(' ');
            const lastName = lastNameParts.join(' ');
            memberId = findPerson('', firstName, lastName, '');
          }

          // Find bought_by person
          let boughtById = null;
          if (boughtByName) {
            const [firstName, ...lastNameParts] = boughtByName.split(' ');
            const lastName = lastNameParts.join(' ');
            boughtById = findPerson('', firstName, lastName, '');
          }

          // Create kibbud record
          await supabase.from('kibbudim').insert({
            shul_id: shulId,
            legacy_member: memberName,
            legacy_kibbud: kibbudName,
            parsha_chodesh: kibbud['Parsha/ Chodesh'],
            year: parseInt(kibbud['Year']) || null,
            event_date: parseDate(kibbud['Date']),
            mi_sheberach: kibbud['Mi Sheberach'],
            legacy_bought_by: boughtByName,
            price: parseAmount(kibbud['Price']),
            reason: kibbud['Reason'],
            kibbud_tag: kibbud['Kibbud tag'],
            member_id: memberId,
            bought_by_id: boughtById,
            kibbud_type_id: kibbudTypeId,
            campaign_id: campaignMap.get('Aliyahs') || campaignMap.get('Kibbudim')
          });

          results.kibbudim++;
        } catch (error: any) {
          console.error('Error importing kibbud:', error);
          results.errors.push(`Kibbud: ${error.message}`);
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
          const isPaid = balance === 0 || invoice['Paid']?.toLowerCase() === 'true';

          const invoicePayload = {
            shul_id: shulId,
            person_id: personId,
            invoice_number: invoice['Invoice Number'],
            legacy_invoice_number: invoice['Invoice Number'],
            legacy_name: invoice['Name'],
            legacy_first_name: invoice['First Name'],
            legacy_last_name: invoice['Last Name'],
            legacy_email: invoice['Email'],
            legacy_phone: invoice['Phone'],
            legacy_cell: invoice['Cell'],
            legacy_campaign: campaignName,
            legacy_tags: invoice['Tags'],
            invoice_date: parseDate(invoice['Created'] || invoice['Date']) || new Date().toISOString().split('T')[0],
            due_date: parseDate(invoice['Due Date']),
            total_amount: amount,
            subtotal: amount,
            balance_due: balance,
            amount_paid: amount - balance,
            paid: isPaid,
            status: (isPaid ? 'paid' : invoice['Status']?.toLowerCase() || 'sent') as any,
            notes: invoice['Notes']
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
      console.log(`Processing ${itemsData.length} invoice line items...`);
      
      // Fetch all invoices at once for better performance
      const { data: allInvoices } = await supabase
        .from('invoices')
        .select('id, invoice_number')
        .eq('shul_id', shulId);
      
      const invoiceMap = new Map<string, string>();
      if (allInvoices) {
        for (const inv of allInvoices) {
          invoiceMap.set(inv.invoice_number, inv.id);
        }
      }
      console.log(`Found ${invoiceMap.size} existing invoices`);
      
      // Process in batches to avoid timeouts
      const BATCH_SIZE = 3000;
      for (let i = 0; i < itemsData.length; i += BATCH_SIZE) {
        const batch = itemsData.slice(i, i + BATCH_SIZE);
        console.log(`Processing batch ${Math.floor(i / BATCH_SIZE) + 1} of ${Math.ceil(itemsData.length / BATCH_SIZE)} (${batch.length} items)`);
        
        const itemsToInsert = [];
        
        for (const item of batch) {
          try {
            const invoiceNumber = item['For Invoice'] || item['Invoice'];
            const invoiceId = invoiceMap.get(invoiceNumber);

            if (!invoiceId) {
              results.errors.push(`Line item: Invoice ${invoiceNumber} not found`);
              continue;
            }

            const campaignName = item['Campaign'];
            const campaignId = campaignName ? campaignMap.get(campaignName) : null;

            const personId = findPerson(
              '',
              item['First Name'],
              item['Last Name'],
              item['Phone'] || item['Mobile']
            );

            itemsToInsert.push({
              invoice_id: invoiceId,
              description: item['Item'] || item['Notes'] || '',
              legacy_item_name: item['Item'],
              parsha_chodesh: item['Parsha / Chodesh'] || item['Parsha/ Chodesh'],
              event_date: parseDate(item['Date']),
              legacy_name: item['Name'],
              legacy_first_name: item['First Name'],
              legacy_last_name: item['Last Name'],
              legacy_phone: item['Phone'],
              legacy_mobile: item['Mobile'],
              legacy_for_invoice: invoiceNumber,
              legacy_campaign: item['Campaign'],
              notes: item['Notes'],
              legacy_tags: item['Tags'],
              unit_price: parseAmount(item['Price']),
              quantity: parseFloat(item['Quantity']) || 1,
              total_amount: parseAmount(item['Total'] || item['Amount']),
              line_total: parseAmount(item['Total'] || item['Amount']),
              tax_rate: 0,
              campaign_id: campaignId,
              person_id: personId
            });
          } catch (error: any) {
            results.errors.push(`Invoice line item prep: ${error.message}`);
          }
        }
        
        // Batch insert
        if (itemsToInsert.length > 0) {
          try {
            const { error } = await supabase
              .from('invoice_items')
              .insert(itemsToInsert);
            
            if (error) {
              console.error('Batch insert error:', error);
              results.errors.push(`Batch insert: ${error.message}`);
            } else {
              results.invoice_items += itemsToInsert.length;
              console.log(`Successfully inserted ${itemsToInsert.length} items`);
            }
          } catch (error: any) {
            results.errors.push(`Batch insert error: ${error.message}`);
          }
        }
      }
      console.log(`Completed invoice items import: ${results.invoice_items} items inserted`);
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
          if (payment['Invoice'] || payment['For Invoice']) {
            const { data: invoice } = await supabase
              .from('invoices')
              .select('id')
              .eq('shul_id', shulId)
              .eq('invoice_number', payment['Invoice'] || payment['For Invoice'])
              .single();
            invoiceId = invoice?.id;
          }

          const paymentPayload = {
            shul_id: shulId,
            person_id: personId,
            legacy_payment_id: payment['Id'],
            type: payment['Type'],
            legacy_name: payment['Name'],
            legacy_phone: payment['Phone'],
            legacy_mobile: payment['Mobile'],
            legacy_email: payment['Email'],
            legacy_for_invoice: payment['For Invoice'] || payment['Invoice'],
            legacy_subscription: payment['Subscription'],
            legacy_campaigns: payment['Campaigns'] || payment['Campaign'],
            legacy_tags: payment['Tags'],
            sent_to_quickbooks: payment['Sent to Quickbooks']?.toLowerCase() === 'true',
            convenience_fee: parseAmount(payment['Convenience Fee']),
            person_notes: payment['Person notes'],
            legacy_processor_account: payment['Processor account'],
            payment_identifier: payment['Payment Identifier'],
            amount: parseAmount(payment['Total'] || payment['Amount']),
            payment_date: parseDate(payment['Date']) || new Date().toISOString().split('T')[0],
            payment_method: payment['Payment Method'] || payment['Type'] || 'other',
            processor_transaction_id: payment['Payment Identifier'] || payment['Transaction ID'],
            reference_number: payment['Payment Identifier'] || payment['Transaction ID'],
            campaign_id: campaignId,
            status: 'completed' as any,
            notes: payment['Note'] || payment['Notes']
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
