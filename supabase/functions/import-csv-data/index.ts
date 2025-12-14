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

// ===== INPUT VALIDATION CONSTANTS =====
const MAX_ROWS_PER_FILE = 10000; // Maximum rows per CSV file
const MAX_STRING_LENGTH = 1000; // Maximum length for text fields
const MAX_NAME_LENGTH = 100; // Maximum length for name fields
const MAX_EMAIL_LENGTH = 255; // Maximum length for email
const MAX_NOTES_LENGTH = 5000; // Maximum length for notes

// ===== VALIDATION HELPERS =====
const sanitizeString = (str: string | null | undefined, maxLength: number = MAX_STRING_LENGTH): string | null => {
  if (!str || typeof str !== 'string') return null;
  // Trim whitespace and limit length
  const sanitized = str.trim().slice(0, maxLength);
  // Remove potentially dangerous characters (basic XSS prevention)
  return sanitized.replace(/[<>]/g, '');
};

const validateEmail = (email: string | null | undefined): string | null => {
  if (!email) return null;
  const sanitized = sanitizeString(email, MAX_EMAIL_LENGTH);
  if (!sanitized) return null;
  // Basic email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(sanitized) ? sanitized.toLowerCase() : null;
};

const validateName = (name: string | null | undefined): string => {
  const sanitized = sanitizeString(name, MAX_NAME_LENGTH);
  return sanitized || 'Unknown';
};

const validateAmount = (amount: string | null | undefined): number => {
  if (!amount) return 0;
  const parsed = parseFloat(String(amount).replace(/[^0-9.-]/g, ''));
  if (isNaN(parsed)) return 0;
  // Limit to reasonable range
  return Math.max(-999999999, Math.min(999999999, parsed));
};

const validatePhone = (phone: string | null | undefined): string | null => {
  if (!phone) return null;
  const digits = String(phone).replace(/[^0-9]/g, '').slice(-10);
  // Must be at least 7 digits to be a valid phone
  return digits.length >= 7 ? digits : null;
};

const validateDate = (dateStr: string | null | undefined): string | null => {
  if (!dateStr || dateStr === '') return null;
  try {
    const date = new Date(String(dateStr));
    if (isNaN(date.getTime())) return null;
    // Limit to reasonable date range (1900-2100)
    if (date.getFullYear() < 1900 || date.getFullYear() > 2100) return null;
    return date.toISOString().split('T')[0];
  } catch {
    return null;
  }
};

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

    // Verify user has admin role for importing data
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id);
    
    const isAdmin = userRoles?.some(r => r.role === 'shul_admin' || r.role === 'super_admin');
    if (!isAdmin) {
      throw new Error('Insufficient permissions: Admin role required for CSV import');
    }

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
      
      // Enforce row limit
      if (lines.length > MAX_ROWS_PER_FILE + 1) { // +1 for header
        throw new Error(`CSV exceeds maximum row limit of ${MAX_ROWS_PER_FILE}`);
      }
      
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

    // Helper functions using validated versions
    const formatPhone = validatePhone;
    const parseDate = validateDate;
    const parseAmount = validateAmount;

    // ===== STEP 1: Import People =====
    if (csvData.people) {
      console.log('Importing people...');
      const peopleData = parseCSV(csvData.people);
      
      for (const person of peopleData) {
        try {
          const personPayload = {
            shul_id: shulId,
            legacy_id: person['Id'] || person['ID'],
            legacy_name: sanitizeString(person['Name'], MAX_NAME_LENGTH * 2),
            title: sanitizeString(person['Title'], 50),
            first_name: validateName(person['First Name']),
            last_name: validateName(person['Last Name']),
            spouse_title: sanitizeString(person['Spouse Title'], 50),
            spouse_first_name: sanitizeString(person['Spouse First Name'], MAX_NAME_LENGTH),
            spouse_last_name: sanitizeString(person['Spouse Last Name'], MAX_NAME_LENGTH),
            email: validateEmail(person['Email']),
            phone: formatPhone(person['Phone']),
            cell: formatPhone(person['Cell']),
            mobile: formatPhone(person['Cell'] || person['Mobile']),
            company: sanitizeString(person['Company'], 200),
            notes: sanitizeString(person['Notes'], MAX_NOTES_LENGTH),
            sms_enabled: person['SMS Enabled']?.toLowerCase() === 'true',
            gender: sanitizeString(person['Gender'], 20),
            address: sanitizeString(person['Address'] || person['Street address'], 500),
            street_address: sanitizeString(person['Street address'], 500),
            address_line_2: sanitizeString(person['Address Line 2'], 200),
            city: sanitizeString(person['City'], 100),
            state: sanitizeString(person['State'], 100),
            zip: sanitizeString(person['Zip'], 20),
            country: sanitizeString(person['Country'], 100),
            date_of_birth: parseDate(person['Date of Birth']),
            hebrew_name: sanitizeString(person['Hebrew Name'], MAX_NAME_LENGTH),
            hebrew_last_name: sanitizeString(person['Hebrew Last Name'], MAX_NAME_LENGTH),
            kohen_levi_yisroel: sanitizeString(person['Kohen/Levi/Yisroel'], 20),
            tags_raw: sanitizeString(person['Tags'], MAX_STRING_LENGTH),
            subscriptions_raw: sanitizeString(person['Subscriptions'], MAX_STRING_LENGTH),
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
      console.log(`Imported ${results.people} people`);
    }

    // ===== STEP 2: Extract and create campaigns from all CSV files =====
    console.log('Extracting campaigns from all CSV data...');
    const campaignNames = new Set<string>();
    
    // Default campaigns
    ['Membership', 'Building Fund', 'Uncategorized', 'Aliyahs', 'Kibbudim', 'General Donations'].forEach(c => campaignNames.add(c));
    
    // Extract from invoices
    if (csvData.invoices) {
      const invoicesData = parseCSV(csvData.invoices);
      invoicesData.forEach(inv => {
        if (inv['Campaign']) campaignNames.add(inv['Campaign'].trim());
      });
    }
    
    // Extract from payments
    if (csvData.payments) {
      const paymentsData = parseCSV(csvData.payments);
      paymentsData.forEach(pay => {
        if (pay['Campaign']) campaignNames.add(pay['Campaign'].trim());
        if (pay['Campaigns']) campaignNames.add(pay['Campaigns'].trim());
      });
    }
    
    // Extract from invoice_items
    if (csvData.invoice_items) {
      const itemsData = parseCSV(csvData.invoice_items);
      itemsData.forEach(item => {
        if (item['Campaign']) campaignNames.add(item['Campaign'].trim());
      });
    }
    
    // Extract from line_items
    if (csvData.line_items) {
      const lineItemsData = parseCSV(csvData.line_items);
      lineItemsData.forEach(item => {
        if (item['Default Campaign']) campaignNames.add(item['Default Campaign'].trim());
      });
    }
    
    console.log(`Found ${campaignNames.size} unique campaigns`);
    
    // Create campaigns
    const campaignMap = new Map<string, string>();
    for (const campaignName of campaignNames) {
      if (!campaignName) continue;
      
      let { data: campaign } = await supabase
        .from('campaigns')
        .select('id')
        .eq('shul_id', shulId)
        .eq('name', campaignName)
        .single();

      if (!campaign) {
        const { data: newCampaign, error } = await supabase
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
        } else if (error) {
          console.error(`Failed to create campaign ${campaignName}:`, error);
        }
      }

      if (campaign) campaignMap.set(campaignName, campaign.id);
    }
    console.log(`Created/found ${campaignMap.size} campaigns`);

    // ===== STEP 3: Get all people for matching =====
    const { data: allPeople } = await supabase
      .from('people')
      .select('id, email, mobile, cell, phone, first_name, last_name, legacy_id, legacy_name')
      .eq('shul_id', shulId);

    console.log(`Loaded ${allPeople?.length || 0} people for matching`);

    const findPerson = (name: string, email: string, firstName: string, lastName: string, phone: string, legacyId?: string): string | null => {
      if (!allPeople) return null;
      
      // Match by legacy_id
      if (legacyId) {
        const match = allPeople.find(p => p.legacy_id === legacyId);
        if (match) return match.id;
      }
      
      // Match by email
      if (email) {
        const match = allPeople.find(p => p.email?.toLowerCase() === email.toLowerCase());
        if (match) return match.id;
      }
      
      // Match by phone
      if (phone) {
        const cleanPhone = formatPhone(phone);
        const match = allPeople.find(p => formatPhone(p.mobile || p.cell || p.phone || '') === cleanPhone);
        if (match) return match.id;
      }
      
      // Match by first + last name
      if (firstName && lastName) {
        const match = allPeople.find(p => 
          p.first_name?.toLowerCase() === firstName.toLowerCase() &&
          p.last_name?.toLowerCase() === lastName.toLowerCase()
        );
        if (match) return match.id;
      }
      
      // Match by full name (legacy_name or Name column)
      if (name) {
        const match = allPeople.find(p => p.legacy_name?.toLowerCase() === name.toLowerCase());
        if (match) return match.id;
        
        // Try splitting name
        const parts = name.split(' ');
        if (parts.length >= 2) {
          const fn = parts[0];
          const ln = parts.slice(1).join(' ');
          const match2 = allPeople.find(p => 
            p.first_name?.toLowerCase() === fn.toLowerCase() &&
            p.last_name?.toLowerCase() === ln.toLowerCase()
          );
          if (match2) return match2.id;
        }
      }
      
      return null;
    };

    // ===== STEP 4: Import Line Items (Products) =====
    const itemMap = new Map<string, string>(); // name -> id
    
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
            is_active: item['Active']?.toLowerCase() !== 'false',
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

          let itemId = existing?.id;
          let error = null;
          
          if (existing) {
            const result = await supabase.from('items').update(itemPayload).eq('id', existing.id);
            error = result.error;
          } else {
            const result = await supabase.from('items').insert(itemPayload).select('id').single();
            error = result.error;
            if (result.data) itemId = result.data.id;
          }

          if (error) {
            results.errors.push(`Item ${item['Name']}: ${error.message}`);
          } else {
            results.items++;
            if (itemId && item['Name']) {
              itemMap.set(item['Name'].toLowerCase(), itemId);
            }
          }
        } catch (error: any) {
          results.errors.push(`Item: ${error.message}`);
        }
      }
      console.log(`Imported ${results.items} items`);
    }

    // Load existing items into itemMap
    const { data: existingItems } = await supabase
      .from('items')
      .select('id, name, legacy_name')
      .eq('shul_id', shulId);
    
    if (existingItems) {
      existingItems.forEach(item => {
        if (item.name) itemMap.set(item.name.toLowerCase(), item.id);
        if (item.legacy_name) itemMap.set(item.legacy_name.toLowerCase(), item.id);
      });
    }
    console.log(`Item map has ${itemMap.size} entries`);

    // ===== STEP 5: Import Subscription Templates =====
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
              active: sub['Active']?.toLowerCase() !== 'false',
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
        console.log(`Imported ${results.subscription_templates} subscription templates`);
      } else {
        // These are person subscriptions
        for (const sub of subscriptionsData) {
          try {
            const personId = findPerson(
              sub['Name'],
              sub['Email'],
              sub['First Name'],
              sub['Last Name'],
              sub['Phone'] || sub['Mobile'],
              sub['person Id']
            );

            if (!personId) {
              results.errors.push(`Subscription: Person "${sub['Name'] || sub['First Name']}" not found`);
              continue;
            }

            const campaignName = sub['Campaign'];
            let campaignId = campaignName ? campaignMap.get(campaignName) : null;
            
            // Use default campaign if not found
            if (!campaignId) {
              campaignId = campaignMap.get('Membership') || campaignMap.get('Uncategorized');
            }

            if (!campaignId) {
              results.errors.push(`Subscription: No campaign found for ${sub['Name']}`);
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
        console.log(`Imported ${results.subscriptions} subscriptions`);
      }
    }

    // ===== STEP 6: Import Kibbudim & Create Kibbud Types =====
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
          const memberId = memberName ? findPerson(memberName, '', '', '', '') : null;

          // Find bought_by person
          const boughtById = boughtByName ? findPerson(boughtByName, '', '', '', '') : null;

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
      console.log(`Imported ${results.kibbudim} kibbudim, ${results.kibbud_types} kibbud types`);
    }

    // ===== STEP 7: Import Invoices =====
    const invoiceMap = new Map<string, string>(); // invoice_number -> id
    
    if (csvData.invoices) {
      console.log('Importing invoices...');
      const invoicesData = parseCSV(csvData.invoices);
      
      for (const invoice of invoicesData) {
        try {
          const personId = findPerson(
            invoice['Name'] || invoice['Person'],
            invoice['Email'],
            invoice['First Name'],
            invoice['Last Name'],
            invoice['Phone'] || invoice['Cell']
          );

          if (!personId) {
            results.errors.push(`Invoice ${invoice['Invoice Number']}: Person "${invoice['Name'] || invoice['Person']}" not found`);
            continue;
          }

          const campaignName = invoice['Campaign'] || 'Uncategorized';
          const amount = parseAmount(invoice['Total'] || invoice['Amount']);
          const balance = parseAmount(invoice['Balance']);
          const isPaid = balance === 0 || invoice['Paid']?.toLowerCase() === 'true';

          const invoicePayload = {
            shul_id: shulId,
            person_id: personId,
            invoice_number: invoice['Invoice Number'],
            legacy_invoice_number: invoice['Invoice Number'],
            legacy_name: invoice['Name'] || invoice['Person'],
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

          let invoiceId = existing?.id;
          let error = null;
          
          if (existing) {
            const result = await supabase.from('invoices').update(invoicePayload).eq('id', existing.id);
            error = result.error;
          } else {
            const result = await supabase.from('invoices').insert(invoicePayload).select('id').single();
            error = result.error;
            if (result.data) invoiceId = result.data.id;
          }

          if (error) {
            results.errors.push(`Invoice ${invoice['Invoice Number']}: ${error.message}`);
          } else {
            results.invoices++;
            if (invoiceId) {
              invoiceMap.set(invoice['Invoice Number'], invoiceId);
            }
          }
        } catch (error: any) {
          results.errors.push(`Invoice: ${error.message}`);
        }
      }
      console.log(`Imported ${results.invoices} invoices`);
    }

    // Load existing invoices into map
    const { data: existingInvoices } = await supabase
      .from('invoices')
      .select('id, invoice_number, legacy_invoice_number')
      .eq('shul_id', shulId);
    
    if (existingInvoices) {
      existingInvoices.forEach(inv => {
        if (inv.invoice_number) invoiceMap.set(inv.invoice_number, inv.id);
        if (inv.legacy_invoice_number) invoiceMap.set(inv.legacy_invoice_number, inv.id);
      });
    }
    console.log(`Invoice map has ${invoiceMap.size} entries`);

    // ===== STEP 8: Import Invoice Line Items =====
    if (csvData.invoice_items) {
      console.log('Importing invoice line items...');
      const itemsData = parseCSV(csvData.invoice_items);
      console.log(`Processing ${itemsData.length} invoice line items...`);
      
      // Log first row columns for debugging
      if (itemsData.length > 0) {
        console.log('Line item columns:', Object.keys(itemsData[0]));
        console.log('First row sample:', JSON.stringify(itemsData[0]));
      }
      
      // Helper to get value with multiple possible column names
      const getCol = (row: any, ...names: string[]) => {
        for (const name of names) {
          // Try exact match
          if (row[name] !== undefined && row[name] !== '') return row[name];
          // Try trimmed match
          const trimmedKey = Object.keys(row).find(k => k.trim() === name.trim());
          if (trimmedKey && row[trimmedKey] !== undefined && row[trimmedKey] !== '') {
            return row[trimmedKey];
          }
          // Try case-insensitive match
          const lowerKey = Object.keys(row).find(k => k.toLowerCase().trim() === name.toLowerCase().trim());
          if (lowerKey && row[lowerKey] !== undefined && row[lowerKey] !== '') {
            return row[lowerKey];
          }
        }
        return undefined;
      };
      
      // Process in batches to avoid timeouts
      const BATCH_SIZE = 500;
      for (let i = 0; i < itemsData.length; i += BATCH_SIZE) {
        const batch = itemsData.slice(i, i + BATCH_SIZE);
        console.log(`Processing batch ${Math.floor(i / BATCH_SIZE) + 1} of ${Math.ceil(itemsData.length / BATCH_SIZE)} (${batch.length} items)`);
        
        const itemsToInsert = [];
        
        for (const item of batch) {
          try {
            // Try multiple column name variations for invoice number
            const invoiceNumber = getCol(item, 'For Invoice', 'ForInvoice', 'Invoice', 'Invoice Number', 'Invoice #', 'InvoiceNumber');
            
            if (!invoiceNumber) {
              console.log('Could not find invoice number in row:', Object.keys(item));
              results.errors.push(`Line item: No invoice number column found`);
              continue;
            }
            
            // Try to find invoice by invoice_number or legacy_invoice_number
            const invoiceNumStr = String(invoiceNumber).trim();
            let invoiceId = invoiceMap.get(invoiceNumStr);
            
            // Also try with/without leading zeros or different formats
            if (!invoiceId) {
              invoiceId = invoiceMap.get(parseInt(invoiceNumStr, 10).toString());
            }

            if (!invoiceId) {
              results.errors.push(`Line item: Invoice "${invoiceNumStr}" not found in database`);
              continue;
            }

            const campaignName = getCol(item, 'Campaign', 'Campaigns');
            const campaignId = campaignName ? campaignMap.get(campaignName) : null;
            
            // Try to match item to items table
            const itemName = getCol(item, 'Item', 'Product', 'Line Item', 'Description');
            const itemId = itemName ? itemMap.get(itemName.toLowerCase()) : null;

            const totalAmount = parseAmount(getCol(item, 'Total', 'Amount', 'Price'));
            const unitPrice = parseAmount(getCol(item, 'Price', 'Unit Price')) || totalAmount;

            itemsToInsert.push({
              invoice_id: invoiceId,
              item_id: itemId,
              description: itemName || getCol(item, 'Notes', 'Description') || 'Line Item',
              legacy_item_name: itemName,
              parsha_chodesh: getCol(item, 'Parsha / Chodesh', 'Parsha/ Chodesh', 'Parsha/Chodesh', 'Parsha'),
              event_date: parseDate(getCol(item, 'Date', 'Event Date')),
              legacy_name: getCol(item, 'Name', 'Person', 'Member'),
              legacy_first_name: getCol(item, 'First Name', 'FirstName'),
              legacy_last_name: getCol(item, 'Last Name', 'LastName'),
              legacy_phone: getCol(item, 'Phone', 'Phone Number'),
              legacy_mobile: getCol(item, 'Mobile', 'Cell', 'Cell Phone'),
              legacy_for_invoice: invoiceNumStr,
              legacy_campaign: campaignName,
              notes: getCol(item, 'Notes', 'Note', 'Comments'),
              legacy_tags: getCol(item, 'Tags', 'Tag'),
              unit_price: unitPrice,
              quantity: parseFloat(getCol(item, 'Quantity', 'Qty')) || 1,
              total_amount: totalAmount || unitPrice,
              line_total: totalAmount || unitPrice,
              tax_rate: 0,
              campaign_id: campaignId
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

    // ===== STEP 9: Import Payments =====
    if (csvData.payments) {
      console.log('Importing payments...');
      const paymentsData = parseCSV(csvData.payments);
      
      for (const payment of paymentsData) {
        try {
          const personId = findPerson(
            payment['Name'] || payment['Person'],
            payment['Email'],
            payment['First Name'],
            payment['Last Name'],
            payment['Phone'] || payment['Mobile']
          );

          if (!personId) {
            results.errors.push(`Payment: Person "${payment['Name'] || payment['Person']}" not found`);
            continue;
          }

          const campaignName = payment['Campaign'] || payment['Campaigns'];
          const campaignId = campaignName ? campaignMap.get(campaignName) : null;
          
          // Find linked invoice
          const invoiceNumber = payment['Invoice'] || payment['For Invoice'];
          const invoiceId = invoiceNumber ? invoiceMap.get(invoiceNumber) : null;

          const paymentPayload = {
            shul_id: shulId,
            person_id: personId,
            legacy_payment_id: payment['Id'],
            type: payment['Type'],
            legacy_name: payment['Name'] || payment['Person'],
            legacy_phone: payment['Phone'],
            legacy_mobile: payment['Mobile'],
            legacy_email: payment['Email'],
            legacy_for_invoice: invoiceNumber,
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
            
            // Create payment application to link payment to invoice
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
      console.log(`Imported ${results.payments} payments`);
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
