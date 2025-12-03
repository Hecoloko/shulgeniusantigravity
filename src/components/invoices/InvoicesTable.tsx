import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DollarSign, Mail, MessageSquare, Phone, ExternalLink, Download, Eye, Check, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { InvoiceDetailDialog } from "./InvoiceDetailDialog";
import { RecordPaymentDialog } from "./RecordPaymentDialog";
import { QuickActionsDropdown, QuickAction } from "@/components/ui/quick-actions-dropdown";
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
}

export function InvoicesTable({ invoices, onInvoiceUpdated }: InvoicesTableProps) {
  const navigate = useNavigate();
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<any | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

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

  const getQuickActions = (invoice: any): QuickAction[] => {
    const actions: QuickAction[] = [
      {
        label: "View details",
        icon: <Eye className="h-4 w-4" />,
        onClick: () => setSelectedInvoice(invoice),
      },
      {
        label: "Download",
        icon: <Download className="h-4 w-4" />,
        onClick: () => {
          console.log('Download invoice', invoice.id);
        },
      },
      {
        label: "Email to member",
        icon: <Mail className="h-4 w-4" />,
        onClick: () => {
          const email = invoice.people?.email;
          if (email) {
            window.open(`mailto:${email}?subject=Invoice ${invoice.invoice_number}`, '_blank');
          }
        },
        disabled: !invoice.people?.email,
      },
      {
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
      },
      {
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
      },
    ];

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
                <TableHead>Invoice #</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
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
                  <TableCell className="font-medium">
                    <button
                      onClick={() => setSelectedInvoice(invoice)}
                      className="text-primary hover:underline cursor-pointer text-left"
                    >
                      {invoice.invoice_number}
                    </button>
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => navigate(`/members/${invoice.person_id}`)}
                      className="font-medium text-primary hover:underline cursor-pointer text-left"
                    >
                      {invoice.people?.first_name} {invoice.people?.last_name}
                    </button>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {invoice.people?.email || '-'}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {invoice.people?.mobile || invoice.people?.phone || '-'}
                  </TableCell>
                  <TableCell>
                    ${(invoice.total_amount || 0).toFixed(2)}
                  </TableCell>
                  <TableCell className={invoice.balance_due > 0 ? 'text-destructive font-semibold' : 'text-green-600'}>
                    ${(invoice.balance_due || 0).toFixed(2)}
                  </TableCell>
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
                  <TableCell className="text-sm">
                    {new Date(invoice.invoice_date).toLocaleDateString()}
                  </TableCell>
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
