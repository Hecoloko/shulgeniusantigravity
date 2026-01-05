import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DollarSign, Mail, MessageSquare, Phone, ExternalLink, Download, Check, X, Eye, Link, Copy, FileText, Printer, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { InvoiceDetailDialog } from "./InvoiceDetailDialog";
import { RecordPaymentDialog } from "./RecordPaymentDialog";
import { QuickActionsDropdown, QuickAction } from "@/components/ui/quick-actions-dropdown";
import { ColumnVisibilityDropdown, ColumnConfig } from "@/components/ui/column-visibility-dropdown";
import { exportToCSV, formatDateForExport, formatCurrencyForExport } from "@/lib/export-utils";
import { generateInvoicePaymentUrl, generatePaymentMessage, copyPaymentLink } from "@/lib/invoice-utils";
import { PaymentLinkCell } from "./PaymentLinkCell";
import { downloadInvoicePDF, printInvoicePDF } from "./InvoicePDF";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface InvoicesTableProps {
  invoices: any[];
  onInvoiceUpdated: () => void;
  sortConfig?: { key: string; direction: 'asc' | 'desc' };
  onSortChange?: (config: { key: string; direction: 'asc' | 'desc' }) => void;
}

function SortableHead({ label, sortKey, currentSort, onSort }: { label: string, sortKey: string, currentSort: any, onSort: any }) {
  if (!currentSort || !onSort) return <TableHead>{label}</TableHead>;

  const isSorted = currentSort.key === sortKey;
  return (
    <TableHead>
      <div
        className="flex items-center gap-1 cursor-pointer hover:text-primary transition-colors select-none"
        onClick={() => onSort({ key: sortKey, direction: isSorted && currentSort.direction === 'asc' ? 'desc' : 'asc' })}
      >
        {label}
        {isSorted ? (
          currentSort.direction === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-50" />
        )}
      </div>
    </TableHead>
  );
}

export function InvoicesTable({ invoices, onInvoiceUpdated, sortConfig, onSortChange }: InvoicesTableProps) {
  const navigate = useNavigate();
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<any | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [shulSlug, setShulSlug] = useState<string | null>(null);
  const [shulName, setShulName] = useState<string>("Organization");
  const [columnConfig, setColumnConfig] = useState<ColumnConfig[]>([
    { key: 'invoice_number', label: 'Invoice #', visible: true },
    { key: 'name', label: 'Name', visible: true },
    { key: 'email', label: 'Email', visible: true },
    { key: 'phone', label: 'Phone', visible: true },
    { key: 'total', label: 'Total', visible: true },
    { key: 'balance', label: 'Balance', visible: true },
    { key: 'paid', label: 'Paid', visible: true },
    { key: 'payment_link', label: 'Payment Link', visible: true },
    { key: 'date', label: 'Date', visible: true },
    { key: 'actions', label: 'Actions', visible: true },
  ]);

  // Fetch shul slug for payment links
  useEffect(() => {
    const fetchShulSlug = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: userData } = await supabase
          .from('users')
          .select('shul_id')
          .eq('id', user.id)
          .single();

        if (userData?.shul_id) {
          const { data: shulData } = await supabase
            .from('shuls')
            .select('slug, name')
            .eq('id', userData.shul_id)
            .single();

          if (shulData?.slug) {
            setShulSlug(shulData.slug);
            setShulName(shulData.name || "Organization");
          }
        }
      }
    };
    fetchShulSlug();
  }, []);

  const toggleColumn = (key: string) => {
    setColumnConfig(prev =>
      prev.map(col => col.key === key ? { ...col, visible: !col.visible } : col)
    );
  };

  const handleExportCSV = () => {
    const dataToExport = invoices.map(inv => ({
      invoice_number: inv.invoice_number,
      first_name: inv.people?.first_name || '',
      last_name: inv.people?.last_name || '',
      email: inv.people?.email || '',
      phone: inv.people?.mobile || inv.people?.phone || '',
      total_amount: formatCurrencyForExport(inv.total_amount),
      balance_due: formatCurrencyForExport(inv.balance_due),
      status: inv.status,
      invoice_date: formatDateForExport(inv.invoice_date),
    }));

    exportToCSV(dataToExport, `invoices-${new Date().toISOString().split('T')[0]}`, [
      { key: 'invoice_number', label: 'Invoice #' },
      { key: 'first_name', label: 'First Name' },
      { key: 'last_name', label: 'Last Name' },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone' },
      { key: 'total_amount', label: 'Total Amount' },
      { key: 'balance_due', label: 'Balance Due' },
      { key: 'status', label: 'Status' },
      { key: 'invoice_date', label: 'Invoice Date' },
    ]);
    toast.success('Invoices exported to CSV');
  };

  const isColumnVisible = (key: string) => columnConfig.find(c => c.key === key)?.visible;

  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === invoices.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(invoices.map(inv => inv.id)));
    }
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const getSelectedInvoices = () => {
    return invoices.filter(inv => selectedIds.has(inv.id));
  };

  const handleBulkEmail = () => {
    const selected = getSelectedInvoices();
    const emails = selected.map(inv => inv.people?.email).filter(Boolean);
    if (emails.length > 0) {
      window.open(`mailto:${emails.join(',')}?subject=Invoice Reminder`, '_blank');
    }
    toast.success(`Emailing ${emails.length} members`);
  };

  const handleBulkMarkPaid = async () => {
    try {
      const { error } = await supabase
        .from('invoices')
        .update({ status: 'paid', balance_due: 0 })
        .in('id', Array.from(selectedIds));

      if (error) throw error;
      toast.success(`Marked ${selectedIds.size} invoices as paid`);
      clearSelection();
      onInvoiceUpdated();
    } catch (error) {
      toast.error('Failed to update invoices');
    }
  };

  const handleBulkDelete = async () => {
    if (!confirm(`Delete ${selectedIds.size} invoices? This cannot be undone.`)) return;

    try {
      const { error } = await supabase
        .from('invoices')
        .delete()
        .in('id', Array.from(selectedIds));

      if (error) throw error;
      toast.success(`Deleted ${selectedIds.size} invoices`);
      clearSelection();
      onInvoiceUpdated();
    } catch (error) {
      toast.error('Failed to delete invoices');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'default';
      case 'overdue':
        return 'destructive';
      case 'partial':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  const sendInvoiceEmail = async (invoice: any, emailType: "new" | "reminder" | "receipt") => {
    const email = invoice.people?.email;
    if (!email) {
      toast.error("Member has no email address on file");
      return;
    }

    try {
      toast.loading("Sending email...", { id: "send-email" });

      const { error } = await supabase.functions.invoke('send-invoice-email', {
        body: {
          invoiceId: invoice.id,
          emailType
        }
      });

      if (error) throw error;

      toast.success(`Invoice email sent to ${email}`, { id: "send-email" });
    } catch (error: any) {
      console.error('Error sending invoice email:', error);
      toast.error(error.message || "Failed to send email", { id: "send-email" });
    }
  };

  const getQuickActions = (invoice: any): QuickAction[] => {
    const paymentUrl = shulSlug ? generateInvoicePaymentUrl(shulSlug, invoice.id) : null;
    const isUnpaid = invoice.status !== 'paid' && (invoice.balance_due || 0) > 0;

    const actions: QuickAction[] = [
      {
        label: "View details",
        icon: <Eye className="h-4 w-4" />,
        onClick: () => setSelectedInvoice(invoice),
      },
    ];

    // Payment link actions for unpaid invoices
    if (isUnpaid && paymentUrl) {
      actions.push({
        label: "Copy payment link",
        icon: <Copy className="h-4 w-4" />,
        onClick: async () => {
          const success = await copyPaymentLink(paymentUrl);
          if (success) toast.success("Payment link copied to clipboard");
          else toast.error("Failed to copy link");
        },
      });

      actions.push({
        label: "Send payment link (WhatsApp)",
        icon: <Link className="h-4 w-4" />,
        onClick: () => {
          const phone = invoice.people?.mobile || invoice.people?.phone;
          const message = generatePaymentMessage(shulName, invoice.invoice_number, invoice.balance_due || 0, paymentUrl);
          const cleanPhone = phone?.replace(/\D/g, '') || '';
          const url = cleanPhone
            ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
            : `https://wa.me/?text=${encodeURIComponent(message)}`;
          window.open(url, '_blank');
        },
      });

      actions.push({
        label: "Send payment link (SMS)",
        icon: <Phone className="h-4 w-4" />,
        onClick: () => {
          const phone = invoice.people?.mobile || invoice.people?.phone;
          const message = generatePaymentMessage(shulName, invoice.invoice_number, invoice.balance_due || 0, paymentUrl);
          const cleanPhone = phone?.replace(/\D/g, '') || '';
          window.location.href = `sms:${cleanPhone}?body=${encodeURIComponent(message)}`;
        },
        disabled: !invoice.people?.mobile && !invoice.people?.phone,
      });
    }

    actions.push({
      label: "Print Invoice",
      icon: <Printer className="h-4 w-4" />,
      onClick: async () => {
        try {
          const { data: items } = await supabase
            .from('invoice_items')
            .select('*')
            .eq('invoice_id', invoice.id);

          await printInvoicePDF({
            invoice: {
              invoice_number: invoice.invoice_number,
              invoice_date: invoice.invoice_date,
              due_date: invoice.due_date,
              total_amount: invoice.total_amount || 0,
              amount_paid: invoice.amount_paid || 0,
              balance_due: invoice.balance_due || 0,
              notes: invoice.notes,
              people: invoice.people,
            },
            items: items || [],
            shulName: shulName,
            paymentUrl: paymentUrl || undefined,
          });
        } catch (error) {
          console.error("Failed to print PDF:", error);
          toast.error("Failed to generate PDF");
        }
      },
    });

    actions.push({
      label: "Download PDF",
      icon: <FileText className="h-4 w-4" />,
      onClick: async () => {
        try {
          const { data: items } = await supabase
            .from('invoice_items')
            .select('*')
            .eq('invoice_id', invoice.id);

          await downloadInvoicePDF({
            invoice: {
              invoice_number: invoice.invoice_number,
              invoice_date: invoice.invoice_date,
              due_date: invoice.due_date,
              total_amount: invoice.total_amount || 0,
              amount_paid: invoice.amount_paid || 0,
              balance_due: invoice.balance_due || 0,
              notes: invoice.notes,
              people: invoice.people,
            },
            items: items || [],
            shulName: shulName,
            paymentUrl: paymentUrl || undefined,
          });
          toast.success("Invoice PDF downloaded");
        } catch (error) {
          console.error("Failed to generate PDF:", error);
          toast.error("Failed to generate PDF");
        }
      },
    });

    actions.push({
      label: "Email to member",
      icon: <Mail className="h-4 w-4" />,
      onClick: () => sendInvoiceEmail(invoice, invoice.status === 'paid' ? 'receipt' : 'new'),
      disabled: !invoice.people?.email,
    });

    if (isUnpaid) {
      actions.push({
        label: "Send reminder",
        icon: <Mail className="h-4 w-4" />,
        onClick: () => sendInvoiceEmail(invoice, 'reminder'),
        disabled: !invoice.people?.email,
      });
    }

    actions.push({
      label: "Share to WhatsApp",
      icon: <MessageSquare className="h-4 w-4" />,
      onClick: () => {
        const phone = invoice.people?.mobile || invoice.people?.phone;
        if (phone) {
          const cleanPhone = phone.replace(/\D/g, '');
          const message = `Invoice ${invoice.invoice_number} - Balance: $${(invoice.balance_due || 0).toFixed(2)}`;
          window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`, '_blank');
        }
      },
      disabled: !invoice.people?.mobile && !invoice.people?.phone,
    });

    actions.push({
      label: "Text balance to member",
      icon: <Phone className="h-4 w-4" />,
      onClick: () => {
        const phone = invoice.people?.mobile || invoice.people?.phone;
        if (phone) {
          const cleanPhone = phone.replace(/\D/g, '');
          const message = `Invoice ${invoice.invoice_number} - Balance: $${(invoice.balance_due || 0).toFixed(2)}`;
          window.open(`sms:${cleanPhone}?body=${encodeURIComponent(message)}`, '_blank');
        }
      },
      disabled: !invoice.people?.mobile && !invoice.people?.phone,
    });

    if (invoice.status !== 'paid') {
      actions.push({
        label: "Add a payment",
        icon: <DollarSign className="h-4 w-4" />,
        onClick: () => setPaymentInvoice(invoice),
      });
    }

    actions.push({
      label: "Open in new tab",
      icon: <ExternalLink className="h-4 w-4" />,
      onClick: () => window.open(`/invoices/${invoice.id}`, '_blank'),
    });

    return actions;
  };

  return (
    <>
      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <Card className="mb-4 p-3 shadow-elegant border-primary/20 bg-primary/5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <span className="font-medium">Bulk Action</span>
              <Badge variant="secondary">{selectedIds.size} selected</Badge>
              <Button variant="ghost" size="sm" onClick={clearSelection}>
                <X className="h-4 w-4 mr-1" />
                Clear
              </Button>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="default" size="sm">
                  ACTIONS ▼
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 bg-background border shadow-lg z-50">
                <DropdownMenuItem onClick={handleBulkEmail}>
                  <Mail className="h-4 w-4 mr-2" />
                  Email Invoice
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => toast.info('Download feature coming soon')}>
                  <Download className="h-4 w-4 mr-2" />
                  Download Invoice
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => {
                  const selected = getSelectedInvoices();
                  const phones = selected.map(inv => inv.people?.mobile || inv.people?.phone).filter(Boolean);
                  if (phones.length > 0) {
                    toast.success(`Texting ${phones.length} members`);
                  }
                }}>
                  <Phone className="h-4 w-4 mr-2" />
                  Text Invoice
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleBulkMarkPaid}>
                  <Check className="h-4 w-4 mr-2" />
                  Mark as Paid
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleBulkDelete} className="text-destructive">
                  <X className="h-4 w-4 mr-2" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </Card>
      )}

      {/* Toolbar with Column Toggle and Export */}
      <div className="flex justify-end gap-2 mb-4">
        <ColumnVisibilityDropdown columns={columnConfig} onToggle={toggleColumn} />
        <Button variant="outline" size="sm" className="gap-2" onClick={handleExportCSV}>
          <Download className="h-4 w-4" />
          EXPORT
        </Button>
      </div>

      <Card className="shadow-elegant overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">
                  <Checkbox
                    checked={selectedIds.size === invoices.length && invoices.length > 0}
                    onCheckedChange={toggleSelectAll}
                  />
                </TableHead>
                {isColumnVisible('invoice_number') && (
                  <SortableHead label="Invoice #" sortKey="invoice_number" currentSort={sortConfig} onSort={onSortChange} />
                )}
                {isColumnVisible('name') && (
                  <SortableHead label="Name" sortKey="name" currentSort={sortConfig} onSort={onSortChange} />
                )}
                {isColumnVisible('email') && <TableHead>Email</TableHead>}
                {isColumnVisible('phone') && <TableHead>Phone</TableHead>}
                {isColumnVisible('total') && (
                  <SortableHead label="Total" sortKey="total_amount" currentSort={sortConfig} onSort={onSortChange} />
                )}
                {isColumnVisible('balance') && (
                  <SortableHead label="Balance" sortKey="balance_due" currentSort={sortConfig} onSort={onSortChange} />
                )}
                {isColumnVisible('paid') && (
                  <SortableHead label="Paid" sortKey="status" currentSort={sortConfig} onSort={onSortChange} />
                )}
                {isColumnVisible('payment_link') && <TableHead>Payment Link</TableHead>}
                {isColumnVisible('date') && (
                  <SortableHead label="Date" sortKey="invoice_date" currentSort={sortConfig} onSort={onSortChange} />
                )}
                {isColumnVisible('actions') && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((invoice) => (
                <TableRow
                  key={invoice.id}
                  className={`hover:bg-muted/50 ${selectedIds.has(invoice.id) ? 'bg-primary/5' : ''}`}
                >
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.has(invoice.id)}
                      onCheckedChange={() => toggleSelect(invoice.id)}
                    />
                  </TableCell>
                  {isColumnVisible('invoice_number') && (
                    <TableCell className="font-medium">
                      <button
                        onClick={() => setSelectedInvoice(invoice)}
                        className="text-primary hover:underline cursor-pointer text-left"
                      >
                        {invoice.invoice_number}
                      </button>
                    </TableCell>
                  )}
                  {isColumnVisible('name') && (
                    <TableCell>
                      <button
                        onClick={() => navigate(`/members/${invoice.person_id}`)}
                        className="font-medium text-primary hover:underline cursor-pointer text-left block"
                      >
                        <div className="flex flex-col">
                          <span>
                            {invoice.people?.first_name
                              ? `${invoice.people.first_name} ${invoice.people.last_name}`
                              : (invoice.people?.legacy_name || 'Unknown')}
                          </span>
                          {invoice.people?.member_number && (
                            <span className="text-xs text-muted-foreground font-mono">#{invoice.people.member_number}</span>
                          )}
                        </div>
                      </button>
                    </TableCell>
                  )}
                  {isColumnVisible('email') && (
                    <TableCell className="text-sm text-muted-foreground">
                      {invoice.people?.email || '-'}
                    </TableCell>
                  )}
                  {isColumnVisible('phone') && (
                    <TableCell className="text-sm text-muted-foreground">
                      {invoice.people?.mobile || invoice.people?.phone || '-'}
                    </TableCell>
                  )}
                  {isColumnVisible('total') && (
                    <TableCell>
                      ${(invoice.total_amount || 0).toFixed(2)}
                    </TableCell>
                  )}
                  {isColumnVisible('balance') && (
                    <TableCell className={invoice.balance_due > 0 ? 'text-destructive font-semibold' : 'text-green-600'}>
                      ${(invoice.balance_due || 0).toFixed(2)}
                    </TableCell>
                  )}
                  {isColumnVisible('paid') && (
                    <TableCell>
                      {invoice.status === 'paid' ? (
                        <span className="text-green-600 flex items-center gap-1">
                          <Check className="h-4 w-4" /> Paid
                        </span>
                      ) : (
                        <Badge variant={getStatusColor(invoice.status)}>
                          {invoice.status?.toUpperCase()}
                        </Badge>
                      )}
                    </TableCell>
                  )}
                  {isColumnVisible('payment_link') && (
                    <TableCell>
                      {invoice.status !== 'paid' && (invoice.balance_due || 0) > 0 && shulSlug ? (
                        <PaymentLinkCell
                          paymentUrl={generateInvoicePaymentUrl(shulSlug, invoice.id)}
                          invoiceNumber={invoice.invoice_number}
                          balanceDue={invoice.balance_due || invoice.total_amount || 0}
                          memberPhone={invoice.people?.mobile || invoice.people?.phone}
                          memberEmail={invoice.people?.email}
                          memberName={`${invoice.people?.first_name || ''} ${invoice.people?.last_name || ''}`.trim()}
                          shulName={shulName}
                        />
                      ) : (
                        <span className="text-muted-foreground text-sm">-</span>
                      )}
                    </TableCell>
                  )}
                  {isColumnVisible('date') && (
                    <TableCell className="text-sm">
                      {new Date(invoice.invoice_date).toLocaleDateString()}
                    </TableCell>
                  )}
                  {isColumnVisible('actions') && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {invoice.status !== 'paid' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPaymentInvoice(invoice)}
                          >
                            <DollarSign className="h-4 w-4 text-green-600" />
                          </Button>
                        )}
                        <QuickActionsDropdown actions={getQuickActions(invoice)} />
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {selectedInvoice && (
        <InvoiceDetailDialog
          open={!!selectedInvoice}
          onOpenChange={(open) => !open && setSelectedInvoice(null)}
          invoice={selectedInvoice}
          onInvoiceUpdated={onInvoiceUpdated}
        />
      )}

      {paymentInvoice && (
        <RecordPaymentDialog
          open={!!paymentInvoice}
          onOpenChange={(open) => !open && setPaymentInvoice(null)}
          invoice={paymentInvoice}
          onPaymentRecorded={onInvoiceUpdated}
        />
      )}
    </>
  );
}
