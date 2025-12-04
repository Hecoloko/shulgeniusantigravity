import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Upload, CheckCircle2, XCircle, Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { exportToCSV, formatDateForExport, formatCurrencyForExport } from "@/lib/export-utils";

// Template definitions for each import type
const TEMPLATES = {
  people: {
    filename: 'people_template.csv',
    headers: ['ID', 'First Name', 'Last Name', 'Email', 'Phone', 'Mobile', 'Cell', 'Address', 'City', 'State', 'Zip', 'Country', 'Title', 'Spouse First Name', 'Spouse Last Name', 'Hebrew Name', 'Kohen/Levi/Yisroel', 'Date of Birth', 'Hebrew Birthday', 'Yahrzeit Date', 'Yahrzeit Hebrew', 'Tags', 'Subscriptions', 'Balance', 'Last Donation', 'Last Donation Date', 'Notes'],
    sample: ['1001', 'John', 'Smith', 'john@example.com', '(555) 123-4567', '(555) 987-6543', '', '123 Main St', 'Brooklyn', 'NY', '11201', 'USA', 'Mr.', 'Jane', 'Smith', 'Yochanan', 'Yisroel', '1980-01-15', '', '', '', 'Member;Board', 'Annual Membership', '0', '100', '2024-01-01', ''],
  },
  invoices: {
    filename: 'invoices_template.csv',
    headers: ['Invoice Number', 'Name', 'First Name', 'Last Name', 'Email', 'Phone', 'Cell', 'Campaign', 'Tags', 'Total', 'Balance', 'Paid', 'Date', 'Notes', 'Member ID'],
    sample: ['1001', 'Smith, John', 'John', 'Smith', 'john@example.com', '(555) 123-4567', '', 'Membership', 'Annual', '500', '500', 'FALSE', '2024-01-01', 'Annual membership dues', ''],
  },
  invoice_items: {
    filename: 'invoice_items_template.csv',
    headers: ['Item', 'Parsha / Chodesh', 'Date', 'Name', 'Phone', 'Mobile', 'For Invoice', 'Campaign', 'Notes', 'Tags', 'Total'],
    sample: ['Membership', '', '2024-01-01', 'Smith, John', '(555) 123-4567', '', '1001', 'Membership', 'Annual dues', '', '500'],
  },
  payments: {
    filename: 'payments_template.csv',
    headers: ['Name', 'Payment Method', 'Amount', 'Date', 'Note', 'Campaign', 'For Invoice', 'Balance Before', 'Balance After', 'Payment Processor', 'Transaction ID', 'Raw Response'],
    sample: ['Smith, John', 'Credit Card', '100', '2024-01-15', 'Monthly payment', 'Membership', '1001', '500', '400', 'Cardknox', 'TXN123456', ''],
  },
  subscriptions: {
    filename: 'subscriptions_template.csv',
    headers: ['Subscription Name', 'Price', 'Recurring Period', 'Active', 'Auto Renew', 'Default', 'Group', 'Description', 'Hidden', 'Sort'],
    sample: ['Annual Membership', '500', 'yearly', 'TRUE', 'TRUE', 'TRUE', 'Membership', 'Annual synagogue membership', 'FALSE', '1'],
  },
  kibbudim: {
    filename: 'kibbudim_template.csv',
    headers: ['Member', 'Kibbud', 'Parsha/Chodesh', 'Year', 'Date', 'Mi Sheberach', 'Bought By', 'Price', 'Reason', 'Kibbud Tag'],
    sample: ['Smith, John', 'Aliyah - Shlishi', 'Bereishis', '5785', '2024-10-05', '', 'Smith, John', '100', '', 'Aliyah'],
  },
  line_items: {
    filename: 'line_items_products_template.csv',
    headers: ['Name', 'Hebrew Description', 'Default Campaign', 'Active', 'Kibbud'],
    sample: ['Aliyah - Shlishi', 'שלישי', 'Aliyahs', 'TRUE', 'TRUE'],
  },
};

const downloadTemplate = (templateKey: keyof typeof TEMPLATES) => {
  const template = TEMPLATES[templateKey];
  const csvContent = [
    template.headers.join(','),
    template.sample.map(val => val.includes(',') ? `"${val}"` : val).join(','),
  ].join('\n');
  
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = template.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  toast.success(`Downloaded ${template.filename}`);
};

export function CSVDataImporter() {
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [results, setResults] = useState<any>(null);
  const [files, setFiles] = useState<{
    people?: File;
    invoices?: File;
    invoice_items?: File;
    payments?: File;
    subscriptions?: File;
    kibbudim?: File;
    line_items?: File;
  }>({});

  const handleFileChange = (key: string, file: File | null) => {
    setFiles(prev => ({ ...prev, [key]: file || undefined }));
  };

  const readFileAsText = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = reject;
      reader.readAsText(file);
    });
  };

  const handleImport = async () => {
    if (Object.keys(files).length === 0) {
      toast.error("Please select at least one CSV file to import");
      return;
    }

    try {
      setLoading(true);
      setResults(null);

      // Read all files
      const csvData: any = {};
      for (const [key, file] of Object.entries(files)) {
        if (file) {
          csvData[key] = await readFileAsText(file);
        }
      }

      // Call import edge function
      const { data, error } = await supabase.functions.invoke('import-csv-data', {
        body: { csvData }
      });

      if (error) throw error;

      setResults(data.results);
      toast.success('Import completed! Check results below.');
    } catch (error: any) {
      console.error('Import error:', error);
      toast.error('Import failed: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // Export functions for each data type
  const exportPeople = async () => {
    try {
      setExporting('people');
      const { data, error } = await supabase
        .from('people')
        .select('*')
        .order('last_name', { ascending: true });
      
      if (error) throw error;
      
      exportToCSV(data || [], 'people_export', [
        { key: 'id', label: 'Member ID' },
        { key: 'legacy_id', label: 'Legacy ID' },
        { key: 'first_name', label: 'First Name' },
        { key: 'last_name', label: 'Last Name' },
        { key: 'email', label: 'Email' },
        { key: 'phone', label: 'Phone' },
        { key: 'mobile', label: 'Mobile' },
        { key: 'cell', label: 'Cell' },
        { key: 'address', label: 'Address' },
        { key: 'street_address', label: 'Street Address' },
        { key: 'address_line_2', label: 'Address Line 2' },
        { key: 'city', label: 'City' },
        { key: 'state', label: 'State' },
        { key: 'zip', label: 'Zip' },
        { key: 'country', label: 'Country' },
        { key: 'title', label: 'Title' },
        { key: 'spouse_first_name', label: 'Spouse First Name' },
        { key: 'spouse_last_name', label: 'Spouse Last Name' },
        { key: 'spouse_title', label: 'Spouse Title' },
        { key: 'spouse_id', label: 'Spouse ID' },
        { key: 'hebrew_name', label: 'Hebrew Name' },
        { key: 'hebrew_last_name', label: 'Hebrew Last Name' },
        { key: 'kohen_levi_yisroel', label: 'Kohen/Levi/Yisroel' },
        { key: 'date_of_birth', label: 'Date of Birth' },
        { key: 'hebrew_birthday', label: 'Hebrew Birthday' },
        { key: 'yahrzeit_date', label: 'Yahrzeit Date' },
        { key: 'yahrzeit_hebrew', label: 'Yahrzeit Hebrew' },
        { key: 'anniversary_date', label: 'Anniversary Date' },
        { key: 'gender', label: 'Gender' },
        { key: 'company', label: 'Company' },
        { key: 'balance', label: 'Balance' },
        { key: 'last_donation', label: 'Last Donation' },
        { key: 'last_donation_date', label: 'Last Donation Date' },
        { key: 'tags_raw', label: 'Tags' },
        { key: 'subscriptions_raw', label: 'Subscriptions' },
        { key: 'notes', label: 'Notes' },
        { key: 'sms_enabled', label: 'SMS Enabled' },
        { key: 'parent_family_id', label: 'Parent Family ID' },
        { key: 'created_at', label: 'Created At' },
        { key: 'updated_at', label: 'Updated At' },
      ]);
      toast.success(`Exported ${data?.length || 0} people`);
    } catch (error: any) {
      toast.error('Export failed: ' + error.message);
    } finally {
      setExporting(null);
    }
  };

  const exportInvoices = async () => {
    try {
      setExporting('invoices');
      const { data, error } = await supabase
        .from('invoices')
        .select('*, people(id, first_name, last_name, legacy_id)')
        .order('invoice_number', { ascending: false });
      
      if (error) throw error;
      
      const formatted = (data || []).map(inv => ({
        ...inv,
        member_id: inv.people?.id,
        member_legacy_id: inv.people?.legacy_id,
        member_name: inv.people ? `${inv.people.last_name}, ${inv.people.first_name}` : '',
      }));
      
      exportToCSV(formatted, 'invoices_export', [
        { key: 'id', label: 'Invoice ID' },
        { key: 'invoice_number', label: 'Invoice Number' },
        { key: 'legacy_invoice_number', label: 'Legacy Invoice Number' },
        { key: 'person_id', label: 'Person ID' },
        { key: 'member_legacy_id', label: 'Member Legacy ID' },
        { key: 'member_name', label: 'Member Name' },
        { key: 'invoice_date', label: 'Invoice Date' },
        { key: 'due_date', label: 'Due Date' },
        { key: 'status', label: 'Status' },
        { key: 'subtotal', label: 'Subtotal' },
        { key: 'tax_amount', label: 'Tax Amount' },
        { key: 'total_amount', label: 'Total Amount' },
        { key: 'amount_paid', label: 'Amount Paid' },
        { key: 'balance_due', label: 'Balance Due' },
        { key: 'paid', label: 'Paid' },
        { key: 'notes', label: 'Notes' },
        { key: 'legacy_campaign', label: 'Legacy Campaign' },
        { key: 'legacy_tags', label: 'Legacy Tags' },
        { key: 'created_at', label: 'Created At' },
        { key: 'updated_at', label: 'Updated At' },
      ]);
      toast.success(`Exported ${data?.length || 0} invoices`);
    } catch (error: any) {
      toast.error('Export failed: ' + error.message);
    } finally {
      setExporting(null);
    }
  };

  const exportInvoiceItems = async () => {
    try {
      setExporting('invoice_items');
      const { data, error } = await supabase
        .from('invoice_items')
        .select('*, invoices(id, invoice_number, person_id), items(id, name), campaigns(id, name)')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const formatted = (data || []).map(item => ({
        ...item,
        invoice_number: item.invoices?.invoice_number,
        invoice_person_id: item.invoices?.person_id,
        item_name: item.items?.name,
        campaign_name: item.campaigns?.name,
      }));
      
      exportToCSV(formatted, 'invoice_items_export', [
        { key: 'id', label: 'Item ID' },
        { key: 'invoice_id', label: 'Invoice ID' },
        { key: 'invoice_number', label: 'Invoice Number' },
        { key: 'invoice_person_id', label: 'Invoice Person ID' },
        { key: 'item_id', label: 'Product Item ID' },
        { key: 'item_name', label: 'Product Item Name' },
        { key: 'description', label: 'Description' },
        { key: 'quantity', label: 'Quantity' },
        { key: 'unit_price', label: 'Unit Price' },
        { key: 'total_amount', label: 'Total Amount' },
        { key: 'line_total', label: 'Line Total' },
        { key: 'tax_rate', label: 'Tax Rate' },
        { key: 'campaign_id', label: 'Campaign ID' },
        { key: 'campaign_name', label: 'Campaign Name' },
        { key: 'event_date', label: 'Event Date' },
        { key: 'parsha_chodesh', label: 'Parsha/Chodesh' },
        { key: 'notes', label: 'Notes' },
        { key: 'legacy_item_name', label: 'Legacy Item Name' },
        { key: 'legacy_campaign', label: 'Legacy Campaign' },
        { key: 'legacy_name', label: 'Legacy Name' },
        { key: 'legacy_for_invoice', label: 'Legacy For Invoice' },
        { key: 'legacy_tags', label: 'Legacy Tags' },
        { key: 'created_at', label: 'Created At' },
      ]);
      toast.success(`Exported ${data?.length || 0} invoice items`);
    } catch (error: any) {
      toast.error('Export failed: ' + error.message);
    } finally {
      setExporting(null);
    }
  };

  const exportPayments = async () => {
    try {
      setExporting('payments');
      const { data, error } = await supabase
        .from('payments')
        .select('*, people(id, first_name, last_name, legacy_id), campaigns(id, name), processor_accounts(id, account_name)')
        .order('payment_date', { ascending: false });
      
      if (error) throw error;
      
      const formatted = (data || []).map(pmt => ({
        ...pmt,
        member_id: pmt.people?.id,
        member_legacy_id: pmt.people?.legacy_id,
        member_name: pmt.people ? `${pmt.people.last_name}, ${pmt.people.first_name}` : '',
        campaign_name: pmt.campaigns?.name,
        processor_name: pmt.processor_accounts?.account_name,
      }));
      
      exportToCSV(formatted, 'payments_export', [
        { key: 'id', label: 'Payment ID' },
        { key: 'legacy_payment_id', label: 'Legacy Payment ID' },
        { key: 'person_id', label: 'Person ID' },
        { key: 'member_legacy_id', label: 'Member Legacy ID' },
        { key: 'member_name', label: 'Member Name' },
        { key: 'payment_date', label: 'Payment Date' },
        { key: 'amount', label: 'Amount' },
        { key: 'convenience_fee', label: 'Convenience Fee' },
        { key: 'payment_method', label: 'Payment Method' },
        { key: 'type', label: 'Type' },
        { key: 'status', label: 'Status' },
        { key: 'campaign_id', label: 'Campaign ID' },
        { key: 'campaign_name', label: 'Campaign Name' },
        { key: 'processor_account_id', label: 'Processor Account ID' },
        { key: 'processor_name', label: 'Processor Name' },
        { key: 'processor_transaction_id', label: 'Processor Transaction ID' },
        { key: 'reference_number', label: 'Reference Number' },
        { key: 'payment_identifier', label: 'Payment Identifier' },
        { key: 'notes', label: 'Notes' },
        { key: 'person_notes', label: 'Person Notes' },
        { key: 'legacy_for_invoice', label: 'Legacy For Invoice' },
        { key: 'legacy_campaigns', label: 'Legacy Campaigns' },
        { key: 'legacy_subscription', label: 'Legacy Subscription' },
        { key: 'legacy_processor_account', label: 'Legacy Processor Account' },
        { key: 'legacy_tags', label: 'Legacy Tags' },
        { key: 'sent_to_quickbooks', label: 'Sent to QuickBooks' },
        { key: 'created_at', label: 'Created At' },
        { key: 'updated_at', label: 'Updated At' },
      ]);
      toast.success(`Exported ${data?.length || 0} payments`);
    } catch (error: any) {
      toast.error('Export failed: ' + error.message);
    } finally {
      setExporting(null);
    }
  };

  const exportSubscriptions = async () => {
    try {
      setExporting('subscriptions');
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*, people(id, first_name, last_name, legacy_id), campaigns(id, name), processor_accounts(id, account_name), subscription_templates(id, name)')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const formatted = (data || []).map(sub => ({
        ...sub,
        member_id: sub.people?.id,
        member_legacy_id: sub.people?.legacy_id,
        member_name: sub.people ? `${sub.people.last_name}, ${sub.people.first_name}` : '',
        campaign_name: sub.campaigns?.name,
        processor_name: sub.processor_accounts?.account_name,
        template_name: sub.subscription_templates?.name,
      }));
      
      exportToCSV(formatted, 'subscriptions_export', [
        { key: 'id', label: 'Subscription ID' },
        { key: 'legacy_subscription_id', label: 'Legacy Subscription ID' },
        { key: 'person_id', label: 'Person ID' },
        { key: 'member_legacy_id', label: 'Member Legacy ID' },
        { key: 'member_name', label: 'Member Name' },
        { key: 'subscription_name', label: 'Subscription Name' },
        { key: 'subscription_template_id', label: 'Template ID' },
        { key: 'template_name', label: 'Template Name' },
        { key: 'amount', label: 'Amount' },
        { key: 'total_amount', label: 'Total Amount' },
        { key: 'convenience_fee', label: 'Convenience Fee' },
        { key: 'frequency', label: 'Frequency' },
        { key: 'type', label: 'Type' },
        { key: 'status', label: 'Status' },
        { key: 'start_date', label: 'Start Date' },
        { key: 'end_date', label: 'End Date' },
        { key: 'next_billing_date', label: 'Next Billing Date' },
        { key: 'number_of_installments', label: 'Number of Installments' },
        { key: 'installments_paid', label: 'Installments Paid' },
        { key: 'campaign_id', label: 'Campaign ID' },
        { key: 'campaign_name', label: 'Campaign Name' },
        { key: 'processor_account_id', label: 'Processor Account ID' },
        { key: 'processor_name', label: 'Processor Name' },
        { key: 'processor_subscription_id', label: 'Processor Subscription ID' },
        { key: 'legacy_campaign', label: 'Legacy Campaign' },
        { key: 'legacy_processor_account', label: 'Legacy Processor Account' },
        { key: 'legacy_tags', label: 'Legacy Tags' },
        { key: 'created_at', label: 'Created At' },
        { key: 'updated_at', label: 'Updated At' },
      ]);
      toast.success(`Exported ${data?.length || 0} subscriptions`);
    } catch (error: any) {
      toast.error('Export failed: ' + error.message);
    } finally {
      setExporting(null);
    }
  };

  const exportKibbudim = async () => {
    try {
      setExporting('kibbudim');
      const { data, error } = await supabase
        .from('kibbudim')
        .select('*, kibbud_types(id, name), invoices(id, invoice_number)')
        .order('created_at', { ascending: false });
      
      if (error) throw error;

      // Fetch member and bought_by data separately due to multiple FK relationships
      const memberIds = [...new Set((data || []).map(k => k.member_id).filter(Boolean))];
      const boughtByIds = [...new Set((data || []).map(k => k.bought_by_id).filter(Boolean))];
      const allPersonIds = [...new Set([...memberIds, ...boughtByIds])];
      
      let peopleMap: Record<string, any> = {};
      if (allPersonIds.length > 0) {
        const { data: peopleData } = await supabase
          .from('people')
          .select('id, first_name, last_name, legacy_id')
          .in('id', allPersonIds);
        peopleMap = (peopleData || []).reduce((acc, p) => ({ ...acc, [p.id]: p }), {});
      }

      // Fetch campaign names separately
      const campaignIds = [...new Set((data || []).map(k => k.campaign_id).filter(Boolean))];
      let campaignMap: Record<string, string> = {};
      if (campaignIds.length > 0) {
        const { data: campaignData } = await supabase
          .from('campaigns')
          .select('id, name')
          .in('id', campaignIds);
        campaignMap = (campaignData || []).reduce((acc, c) => ({ ...acc, [c.id]: c.name }), {});
      }
      
      const formatted = (data || []).map(k => {
        const member = k.member_id ? peopleMap[k.member_id] : null;
        const boughtBy = k.bought_by_id ? peopleMap[k.bought_by_id] : null;
        return {
          ...k,
          member_uuid: member?.id,
          member_legacy_id: member?.legacy_id,
          member_name: member ? `${member.last_name}, ${member.first_name}` : '',
          bought_by_uuid: boughtBy?.id,
          bought_by_legacy_id: boughtBy?.legacy_id,
          bought_by_name: boughtBy ? `${boughtBy.last_name}, ${boughtBy.first_name}` : '',
          kibbud_type_name: k.kibbud_types?.name,
          campaign_name: k.campaign_id ? campaignMap[k.campaign_id] : '',
          invoice_number: k.invoices?.invoice_number,
        };
      });
      
      exportToCSV(formatted, 'kibbudim_export', [
        { key: 'id', label: 'Kibbud ID' },
        { key: 'member_id', label: 'Member ID' },
        { key: 'member_legacy_id', label: 'Member Legacy ID' },
        { key: 'member_name', label: 'Member Name' },
        { key: 'kibbud_type_id', label: 'Kibbud Type ID' },
        { key: 'kibbud_type_name', label: 'Kibbud Type Name' },
        { key: 'kibbud_tag', label: 'Kibbud Tag' },
        { key: 'parsha_chodesh', label: 'Parsha/Chodesh' },
        { key: 'year', label: 'Year' },
        { key: 'event_date', label: 'Event Date' },
        { key: 'price', label: 'Price' },
        { key: 'mi_sheberach', label: 'Mi Sheberach' },
        { key: 'reason', label: 'Reason' },
        { key: 'bought_by_id', label: 'Bought By ID' },
        { key: 'bought_by_legacy_id', label: 'Bought By Legacy ID' },
        { key: 'bought_by_name', label: 'Bought By Name' },
        { key: 'campaign_id', label: 'Campaign ID' },
        { key: 'campaign_name', label: 'Campaign Name' },
        { key: 'invoice_id', label: 'Invoice ID' },
        { key: 'invoice_number', label: 'Invoice Number' },
        { key: 'invoice_line_item_id', label: 'Invoice Line Item ID' },
        { key: 'legacy_member', label: 'Legacy Member' },
        { key: 'legacy_kibbud', label: 'Legacy Kibbud' },
        { key: 'legacy_bought_by', label: 'Legacy Bought By' },
        { key: 'created_at', label: 'Created At' },
      ]);
      toast.success(`Exported ${data?.length || 0} kibbudim`);
    } catch (error: any) {
      toast.error('Export failed: ' + error.message);
    } finally {
      setExporting(null);
    }
  };

  const exportLineItems = async () => {
    try {
      setExporting('line_items');
      const { data, error } = await supabase
        .from('items')
        .select('*')
        .order('name', { ascending: true });
      
      if (error) throw error;

      // Fetch campaign names separately due to multiple FK relationships
      const campaignIds = [...new Set((data || []).map(i => i.default_campaign_id).filter(Boolean))];
      let campaignMap: Record<string, string> = {};
      if (campaignIds.length > 0) {
        const { data: campaignData } = await supabase
          .from('campaigns')
          .select('id, name')
          .in('id', campaignIds);
        campaignMap = (campaignData || []).reduce((acc, c) => ({ ...acc, [c.id]: c.name }), {});
      }
      
      const formatted = (data || []).map(item => ({
        ...item,
        default_campaign_name: item.default_campaign_id ? campaignMap[item.default_campaign_id] : '',
      }));
      
      exportToCSV(formatted, 'line_items_products_export', [
        { key: 'id', label: 'Item ID' },
        { key: 'legacy_name', label: 'Legacy Name' },
        { key: 'name', label: 'Name' },
        { key: 'description', label: 'Description' },
        { key: 'hebrew_description', label: 'Hebrew Description' },
        { key: 'price', label: 'Price' },
        { key: 'item_type', label: 'Item Type' },
        { key: 'is_active', label: 'Is Active' },
        { key: 'is_kibbud', label: 'Is Kibbud' },
        { key: 'is_taxable', label: 'Is Taxable' },
        { key: 'default_campaign_id', label: 'Default Campaign ID' },
        { key: 'default_campaign_name', label: 'Default Campaign Name' },
        { key: 'campaign_id', label: 'Campaign ID' },
        { key: 'created_at', label: 'Created At' },
        { key: 'updated_at', label: 'Updated At' },
      ]);
      toast.success(`Exported ${data?.length || 0} line items/products`);
    } catch (error: any) {
      toast.error('Export failed: ' + error.message);
    } finally {
      setExporting(null);
    }
  };

  return (
    <Card className="shadow-elegant">
      <CardHeader>
        <CardTitle>Import / Export CSV Data</CardTitle>
        <CardDescription>
          Import historical data from CSV files or export current data with all IDs for backup and matching.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Alert>
          <AlertDescription>
            <strong>Import Order:</strong> Files will be imported in the correct order automatically.
            Make sure your CSV files match the expected format from your previous system.
          </AlertDescription>
        </Alert>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* People / Members */}
          <div className="space-y-2 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <Label htmlFor="people" className="text-base font-medium">People / Members</Label>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => downloadTemplate('people')}
                  title="Download Template"
                >
                  <FileText className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportPeople}
                  disabled={exporting === 'people'}
                >
                  {exporting === 'people' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="ml-1">Export</span>
                </Button>
              </div>
            </div>
            <input
              id="people"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('people', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.people && (
              <p className="text-xs text-muted-foreground">✓ {files.people.name}</p>
            )}
          </div>

          {/* Invoices */}
          <div className="space-y-2 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <Label htmlFor="invoices" className="text-base font-medium">Invoices</Label>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => downloadTemplate('invoices')}
                  title="Download Template"
                >
                  <FileText className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportInvoices}
                  disabled={exporting === 'invoices'}
                >
                  {exporting === 'invoices' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="ml-1">Export</span>
                </Button>
              </div>
            </div>
            <input
              id="invoices"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('invoices', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.invoices && (
              <p className="text-xs text-muted-foreground">✓ {files.invoices.name}</p>
            )}
          </div>

          {/* Invoice Line Items */}
          <div className="space-y-2 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <Label htmlFor="invoice_items" className="text-base font-medium">Invoice Line Items</Label>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => downloadTemplate('invoice_items')}
                  title="Download Template"
                >
                  <FileText className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportInvoiceItems}
                  disabled={exporting === 'invoice_items'}
                >
                  {exporting === 'invoice_items' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="ml-1">Export</span>
                </Button>
              </div>
            </div>
            <input
              id="invoice_items"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('invoice_items', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.invoice_items && (
              <p className="text-xs text-muted-foreground">✓ {files.invoice_items.name}</p>
            )}
          </div>

          {/* Payments */}
          <div className="space-y-2 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <Label htmlFor="payments" className="text-base font-medium">Payments</Label>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => downloadTemplate('payments')}
                  title="Download Template"
                >
                  <FileText className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportPayments}
                  disabled={exporting === 'payments'}
                >
                  {exporting === 'payments' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="ml-1">Export</span>
                </Button>
              </div>
            </div>
            <input
              id="payments"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('payments', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.payments && (
              <p className="text-xs text-muted-foreground">✓ {files.payments.name}</p>
            )}
          </div>

          {/* Subscriptions */}
          <div className="space-y-2 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <Label htmlFor="subscriptions" className="text-base font-medium">Subscriptions</Label>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => downloadTemplate('subscriptions')}
                  title="Download Template"
                >
                  <FileText className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportSubscriptions}
                  disabled={exporting === 'subscriptions'}
                >
                  {exporting === 'subscriptions' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="ml-1">Export</span>
                </Button>
              </div>
            </div>
            <input
              id="subscriptions"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('subscriptions', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.subscriptions && (
              <p className="text-xs text-muted-foreground">✓ {files.subscriptions.name}</p>
            )}
          </div>

          {/* Kibbudim / Aliyahs */}
          <div className="space-y-2 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <Label htmlFor="kibbudim" className="text-base font-medium">Kibbudim / Aliyahs</Label>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => downloadTemplate('kibbudim')}
                  title="Download Template"
                >
                  <FileText className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportKibbudim}
                  disabled={exporting === 'kibbudim'}
                >
                  {exporting === 'kibbudim' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="ml-1">Export</span>
                </Button>
              </div>
            </div>
            <input
              id="kibbudim"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('kibbudim', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.kibbudim && (
              <p className="text-xs text-muted-foreground">✓ {files.kibbudim.name}</p>
            )}
          </div>

          {/* Line Items (Products) */}
          <div className="space-y-2 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <Label htmlFor="line_items" className="text-base font-medium">Line Items (Products)</Label>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => downloadTemplate('line_items')}
                  title="Download Template"
                >
                  <FileText className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportLineItems}
                  disabled={exporting === 'line_items'}
                >
                  {exporting === 'line_items' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="ml-1">Export</span>
                </Button>
              </div>
            </div>
            <input
              id="line_items"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('line_items', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.line_items && (
              <p className="text-xs text-muted-foreground">✓ {files.line_items.name}</p>
            )}
          </div>
        </div>

        <Button
          onClick={handleImport}
          disabled={loading || Object.keys(files).filter(k => files[k as keyof typeof files]).length === 0}
          className="w-full bg-gradient-primary"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Importing Data...
            </>
          ) : (
            <>
              <Upload className="mr-2 h-4 w-4" />
              Import Data
            </>
          )}
        </Button>

        {results && (
          <div className="space-y-4 pt-4 border-t">
            <h3 className="font-semibold text-lg">Import Results</h3>
            
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.people || 0}</p>
                  <p className="text-xs text-muted-foreground">People</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.campaigns || 0}</p>
                  <p className="text-xs text-muted-foreground">Campaigns</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.items || 0}</p>
                  <p className="text-xs text-muted-foreground">Items</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.invoices || 0}</p>
                  <p className="text-xs text-muted-foreground">Invoices</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.invoice_items || 0}</p>
                  <p className="text-xs text-muted-foreground">Invoice Items</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.payments || 0}</p>
                  <p className="text-xs text-muted-foreground">Payments</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.subscriptions || 0}</p>
                  <p className="text-xs text-muted-foreground">Subscriptions</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.subscription_templates || 0}</p>
                  <p className="text-xs text-muted-foreground">Templates</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.kibbud_types || 0}</p>
                  <p className="text-xs text-muted-foreground">Kibbud Types</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.kibbudim || 0}</p>
                  <p className="text-xs text-muted-foreground">Kibbudim</p>
                </div>
              </div>
            </div>

            {results.errors && results.errors.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <XCircle className="h-5 w-5 text-destructive" />
                  <h4 className="font-medium">Errors ({results.errors.length})</h4>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
                  {results.errors.slice(0, 20).map((error: string, index: number) => (
                    <p key={index} className="text-muted-foreground">• {error}</p>
                  ))}
                  {results.errors.length > 20 && (
                    <p className="text-muted-foreground italic">
                      ... and {results.errors.length - 20} more errors
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
