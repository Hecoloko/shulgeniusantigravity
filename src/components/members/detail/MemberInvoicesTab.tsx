import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Plus, Mail, MessageSquare, Phone, DollarSign, ExternalLink, Eye, Send, FileText, Copy, Link } from "lucide-react";
import { toast } from "sonner";
import { InvoiceDetailDialog } from "@/components/invoices/InvoiceDetailDialog";
import { CreateInvoiceDialog } from "@/components/invoices/CreateInvoiceDialog";
import { RecordPaymentDialog } from "@/components/invoices/RecordPaymentDialog";
import { PaymentLinkCell } from "@/components/invoices/PaymentLinkCell";
import { QuickActionsDropdown, QuickAction } from "@/components/ui/quick-actions-dropdown";
import { generateInvoicePaymentUrl, generatePaymentMessage, copyPaymentLink } from "@/lib/invoice-utils";
import { downloadInvoicePDF } from "@/components/invoices/InvoicePDF";
import { format } from "date-fns";

interface MemberInvoicesTabProps {
  memberId: string;
  memberEmail?: string;
  memberPhone?: string;
  memberName?: string;
  onDataChanged?: () => void;
}

export const MemberInvoicesTab = ({ memberId, memberEmail, memberPhone, memberName, onDataChanged }: MemberInvoicesTabProps) => {
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState<any>(null);
  const [shulSlug, setShulSlug] = useState<string | null>(null);
  const [shulName, setShulName] = useState<string>("Organization");

  useEffect(() => {
    fetchInvoices();
    fetchShulInfo();

    const channel = supabase
      .channel('member-invoices-list-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'invoices',
          filter: `person_id=eq.${memberId}`,
        },
        () => {
          fetchInvoices();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [memberId]);

  const fetchShulInfo = async () => {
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

  const fetchInvoices = async () => {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('person_id', memberId)
        .order('invoice_date', { ascending: false });

      if (error) throw error;
      const newInvoices = data || [];
      setInvoices(newInvoices);

      // Refresh selected invoice if it exists
      if (selectedInvoice) {
        const updatedSelected = newInvoices.find(inv => inv.id === selectedInvoice.id);
        if (updatedSelected) {
          setSelectedInvoice(updatedSelected);
        }
      }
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

      let errorMessage = error.message || "Failed to send email";

      // Try to parse detailed error from Edge Function response
      if (error && typeof error === 'object' && 'context' in error) {
        // Supabase FunctionsHttpError sometimes puts the response in context
        // But easier to just check if it's a fetch error with a response
      }

      // If it's a FunctionsHttpError, the body might be readable?
      // Supabase JS client throws an error that might contain the body text if it's not JSON?
      // Actually, for 500 errors, the body is often in the error context or we need to rely on the server logs.
      // But since I updated the server to return JSON even on 500, the client *should* try to parse it.

      // Improve client-side error extraction
      if (error.context && error.context.json) {
        const errorBody = await error.context.json().catch(() => ({}));
        if (errorBody.error) {
          errorMessage = errorBody.error;
        }
      }

      toast.error(errorMessage, { id: "send-email", duration: 5000 });
    }
  };

  const getQuickActions = (invoice: any): QuickAction[] => {
    const paymentUrl = shulSlug ? generateInvoicePaymentUrl(shulSlug, invoice.id) : null;
    const isUnpaid = invoice.status !== 'paid' && (invoice.balance_due || 0) > 0;

    const actions: QuickAction[] = [
      {
        label: "View details",
        icon: <Eye className="h-4 w-4" />,
        onClick: () => {
          setSelectedInvoice(invoice);
          setShowDetail(true);
        },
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
          const message = generatePaymentMessage(shulName, invoice.invoice_number, invoice.balance_due || 0, paymentUrl);
          const cleanPhone = memberPhone?.replace(/\D/g, '') || '';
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
          const message = generatePaymentMessage(shulName, invoice.invoice_number, invoice.balance_due || 0, paymentUrl);
          const cleanPhone = memberPhone?.replace(/\D/g, '') || '';
          window.location.href = `sms:${cleanPhone}?body=${encodeURIComponent(message)}`;
        },
        disabled: !memberPhone,
      });
    }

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
              people: { first_name: memberName?.split(' ')[0], last_name: memberName?.split(' ').slice(1).join(' '), email: memberEmail, phone: memberPhone },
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
      icon: <Send className="h-4 w-4" />,
      onClick: () => sendInvoiceEmail(invoice, invoice.status === 'paid' ? 'receipt' : 'new'),
      disabled: !memberEmail,
    });

    if (isUnpaid) {
      actions.push({
        label: "Send reminder",
        icon: <Mail className="h-4 w-4" />,
        onClick: () => sendInvoiceEmail(invoice, 'reminder'),
        disabled: !memberEmail,
      });
    }

    actions.push({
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
    });

    actions.push({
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
