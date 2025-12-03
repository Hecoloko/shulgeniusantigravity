import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DollarSign, Mail, MessageSquare, Phone, ExternalLink, Download, Eye } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { InvoiceDetailDialog } from "./InvoiceDetailDialog";
import { RecordPaymentDialog } from "./RecordPaymentDialog";
import { QuickActionsDropdown, QuickAction } from "@/components/ui/quick-actions-dropdown";

interface InvoicesTableProps {
  invoices: any[];
  onInvoiceUpdated: () => void;
}

export function InvoicesTable({ invoices, onInvoiceUpdated }: InvoicesTableProps) {
  const navigate = useNavigate();
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<any | null>(null);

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
          // TODO: Implement PDF download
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
      <Card className="shadow-elegant overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((invoice) => (
                <TableRow key={invoice.id} className="hover:bg-muted/50">
                  <TableCell className="font-medium">
                    <button
                      onClick={() => setSelectedInvoice(invoice)}
                      className="text-primary hover:underline cursor-pointer text-left"
                    >
                      {invoice.invoice_number}
                    </button>
                  </TableCell>
                  <TableCell>
                    <div>
                      <button
                        onClick={() => navigate(`/members/${invoice.person_id}`)}
                        className="font-medium text-primary hover:underline cursor-pointer text-left"
                      >
                        {invoice.people?.first_name} {invoice.people?.last_name}
                      </button>
                      {invoice.people?.email && (
                        <div className="text-sm text-muted-foreground">
                          {invoice.people.email}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {new Date(invoice.invoice_date).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    {invoice.due_date 
                      ? new Date(invoice.due_date).toLocaleDateString()
                      : '-'}
                  </TableCell>
                  <TableCell>
                    ${(invoice.total_amount || 0).toFixed(2)}
                  </TableCell>
                  <TableCell className="font-semibold">
                    ${(invoice.balance_due || 0).toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={getStatusColor(invoice.status)}>
                      {invoice.status?.toUpperCase()}
                    </Badge>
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
