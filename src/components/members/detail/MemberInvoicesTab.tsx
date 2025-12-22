import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Plus, Mail, MessageSquare, Phone, DollarSign, ExternalLink, Download, Eye, Send } from "lucide-react";
import { toast } from "sonner";
import { InvoiceDetailDialog } from "@/components/invoices/InvoiceDetailDialog";
import { CreateInvoiceDialog } from "@/components/invoices/CreateInvoiceDialog";
import { RecordPaymentDialog } from "@/components/invoices/RecordPaymentDialog";
import { QuickActionsDropdown, QuickAction } from "@/components/ui/quick-actions-dropdown";
import { format } from "date-fns";

interface MemberInvoicesTabProps {
  memberId: string;
  memberEmail?: string;
  memberPhone?: string;
  onDataChanged?: () => void;
}

export const MemberInvoicesTab = ({ memberId, memberEmail, memberPhone, onDataChanged }: MemberInvoicesTabProps) => {
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState<any>(null);

  useEffect(() => {
    fetchInvoices();
  }, [memberId]);

  const fetchInvoices = async () => {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('person_id', memberId)
        .order('invoice_date', { ascending: false });

      if (error) throw error;
      setInvoices(data || []);
    } catch (error: any) {
      console.error('Error fetching invoices:', error);
      toast.error('Failed to load invoices');
    } finally {
      setLoading(false);
    }
  };

  const handleDataChanged = () => {
    fetchInvoices();
    onDataChanged?.();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid': return 'bg-green-500';
      case 'partial': return 'bg-yellow-500';
      case 'overdue': return 'bg-red-500';
      case 'sent': return 'bg-blue-500';
      case 'draft': return 'bg-gray-500';
      default: return 'bg-gray-500';
    }
  };

  const sendInvoiceEmail = async (invoice: any, emailType: "new" | "reminder" | "receipt") => {
    if (!memberEmail) {
      toast.error("Member has no email address on file");
      return;
    }

    try {
      toast.loading("Sending email...", { id: "send-email" });
      
      const { data, error } = await supabase.functions.invoke('send-invoice-email', {
        body: { 
          invoiceId: invoice.id, 
          emailType 
        }
      });

      if (error) throw error;
      
      toast.success(`Invoice email sent to ${memberEmail}`, { id: "send-email" });
    } catch (error: any) {
      console.error('Error sending invoice email:', error);
      toast.error(error.message || "Failed to send email", { id: "send-email" });
    }
  };

  const getQuickActions = (invoice: any): QuickAction[] => {
    const actions: QuickAction[] = [
      {
        label: "View details",
        icon: <Eye className="h-4 w-4" />,
        onClick: () => {
          setSelectedInvoice(invoice);
          setShowDetail(true);
        },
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
        icon: <Send className="h-4 w-4" />,
        onClick: () => sendInvoiceEmail(invoice, invoice.status === 'paid' ? 'receipt' : 'new'),
        disabled: !memberEmail,
      },
      {
        label: "Send reminder",
        icon: <Mail className="h-4 w-4" />,
        onClick: () => sendInvoiceEmail(invoice, 'reminder'),
        disabled: !memberEmail || invoice.status === 'paid',
      },
      {
        label: "Share to WhatsApp",
        icon: <MessageSquare className="h-4 w-4" />,
        onClick: () => {
          if (memberPhone) {
            const cleanPhone = memberPhone.replace(/\D/g, '');
            const message = `Invoice ${invoice.invoice_number} - Balance: $${(invoice.balance_due || 0).toFixed(2)}`;
            window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`, '_blank');
          }
        },
        disabled: !memberPhone,
      },
      {
        label: "Text balance to member",
        icon: <Phone className="h-4 w-4" />,
        onClick: () => {
          if (memberPhone) {
            const cleanPhone = memberPhone.replace(/\D/g, '');
            const message = `Invoice ${invoice.invoice_number} - Balance: $${(invoice.balance_due || 0).toFixed(2)}`;
            window.open(`sms:${cleanPhone}?body=${encodeURIComponent(message)}`, '_blank');
          }
        },
        disabled: !memberPhone,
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

  if (loading) {
    return (
      <Card className="shadow-elegant">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Invoice History</CardTitle>
              <CardDescription>All invoices for this member</CardDescription>
            </div>
            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create Invoice
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {invoices.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice #</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="font-medium">
                      <button
                        onClick={() => {
                          setSelectedInvoice(invoice);
                          setShowDetail(true);
                        }}
                        className="text-primary hover:underline cursor-pointer text-left"
                      >
                        {invoice.invoice_number}
                      </button>
                    </TableCell>
                    <TableCell>{format(new Date(invoice.invoice_date), 'MMM dd, yyyy')}</TableCell>
                    <TableCell>{invoice.due_date ? format(new Date(invoice.due_date), 'MMM dd, yyyy') : '-'}</TableCell>
                    <TableCell>${(invoice.total_amount || 0).toFixed(2)}</TableCell>
                    <TableCell>${(invoice.amount_paid || 0).toFixed(2)}</TableCell>
                    <TableCell className={invoice.balance_due > 0 ? 'text-destructive font-semibold' : ''}>
                      ${(invoice.balance_due || 0).toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <Badge className={getStatusColor(invoice.status)}>
                        {invoice.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <QuickActionsDropdown actions={getQuickActions(invoice)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No invoices found for this member
            </div>
          )}
        </CardContent>
      </Card>

      <CreateInvoiceDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onInvoiceCreated={handleDataChanged}
        preselectedMemberId={memberId}
      />

      {selectedInvoice && (
        <InvoiceDetailDialog
          open={showDetail}
          onOpenChange={setShowDetail}
          invoice={selectedInvoice}
          onInvoiceUpdated={handleDataChanged}
        />
      )}

      {paymentInvoice && (
        <RecordPaymentDialog
          open={!!paymentInvoice}
          onOpenChange={(open) => !open && setPaymentInvoice(null)}
          invoice={paymentInvoice}
          onPaymentRecorded={handleDataChanged}
        />
      )}
    </>
  );
};
