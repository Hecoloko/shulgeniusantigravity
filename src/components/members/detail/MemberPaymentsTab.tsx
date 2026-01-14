import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, RotateCcw, Eye, Download, Mail, MessageSquare, Phone, ExternalLink, Printer } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { QuickActionsDropdown, QuickAction } from "@/components/ui/quick-actions-dropdown";

interface MemberPaymentsTabProps {
  memberId: string;
  memberEmail?: string;
  memberPhone?: string;
  onDataChanged?: () => void;
}

export const MemberPaymentsTab = ({ memberId, memberEmail, memberPhone, onDataChanged }: MemberPaymentsTabProps) => {
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<any[]>([]);

  useEffect(() => {
    fetchPayments();

    const channel = supabase
      .channel('member-payments-list-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'payments',
          filter: `person_id=eq.${memberId}`,
        },
        () => {
          fetchPayments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [memberId]);

  const fetchPayments = async () => {
    try {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          payment_applications (
            amount,
            invoice:invoices (
              invoice_number
            )
          )
        `)
        .eq('person_id', memberId)
        .order('payment_date', { ascending: false });

      if (error) throw error;
      setPayments(data || []);
    } catch (error: any) {
      console.error('Error fetching payments:', error);
      toast.error('Failed to load payments');
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-500';
      case 'processing': return 'bg-blue-500';
      case 'pending': return 'bg-yellow-500';
      case 'failed': return 'bg-red-500';
      case 'refunded': return 'bg-purple-500';
      default: return 'bg-gray-500';
    }
  };

  const handleRefund = async (payment: any) => {
    if (!confirm(`Refund $${payment.amount.toFixed(2)} payment? This action cannot be undone.`)) return;

    try {
      const { data, error } = await supabase.functions.invoke('cardknox-transaction', {
        body: {
          transaction_type: 'refund',
          processor_account_id: payment.processor_account_id,
          payment_id: payment.id,
          ref_num: payment.processor_transaction_id,
          amount: payment.amount,
          reason: 'Admin refund request'
        }
      });

      if (error) throw error;

      toast.success('Payment refunded successfully');
      fetchPayments();
      onDataChanged?.();
    } catch (error: any) {
      console.error('Refund error:', error);
      toast.error(error.message || 'Failed to process refund');
    }
  };

  const getQuickActions = (payment: any): QuickAction[] => {
    const actions: QuickAction[] = [
      {
        label: "Download receipt",
        icon: <Download className="h-4 w-4" />,
        onClick: () => {
          console.log('Download receipt', payment.id);
        },
      },
      {
        label: "Print receipt",
        icon: <Printer className="h-4 w-4" />,
        onClick: () => {
          console.log('Print receipt', payment.id);
        },
      },
      {
        label: "Email receipt",
        icon: <Mail className="h-4 w-4" />,
        onClick: () => {
          if (memberEmail) {
            window.open(`mailto:${memberEmail}?subject=Payment Receipt - $${payment.amount.toFixed(2)}`, '_blank');
          }
        },
        disabled: !memberEmail,
      },
      {
        label: "Share to WhatsApp",
        icon: <MessageSquare className="h-4 w-4" />,
        onClick: () => {
          if (memberPhone) {
            const cleanPhone = memberPhone.replace(/\D/g, '');
            const message = `Payment receipt: $${payment.amount.toFixed(2)} on ${format(new Date(payment.payment_date), 'MMM dd, yyyy')}`;
            window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`, '_blank');
          }
        },
        disabled: !memberPhone,
      },
      {
        label: "Text receipt",
        icon: <Phone className="h-4 w-4" />,
        onClick: () => {
          if (memberPhone) {
            const cleanPhone = memberPhone.replace(/\D/g, '');
            const message = `Payment receipt: $${payment.amount.toFixed(2)} on ${format(new Date(payment.payment_date), 'MMM dd, yyyy')}`;
            window.open(`sms:${cleanPhone}?body=${encodeURIComponent(message)}`, '_blank');
          }
        },
        disabled: !memberPhone,
      },
    ];

    if (payment.status === 'completed' && payment.payment_method === 'credit_card' && payment.processor_transaction_id) {
      actions.push({
        label: "Refund payment",
        icon: <RotateCcw className="h-4 w-4" />,
        onClick: () => handleRefund(payment),
        destructive: true,
      });
    }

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
    <Card className="shadow-elegant">
      <CardHeader>
        <CardTitle>Payment History</CardTitle>
        <CardDescription>All payments made by this member</CardDescription>
      </CardHeader>
      <CardContent>
        {payments.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Applied To</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell>{format(new Date(payment.payment_date), 'MMM dd, yyyy')}</TableCell>
                  <TableCell className="font-semibold">${payment.amount.toFixed(2)}</TableCell>
                  <TableCell className="capitalize">{payment.payment_method || '-'}</TableCell>
                  <TableCell>{payment.reference_number || '-'}</TableCell>
                  <TableCell>
                    {payment.payment_applications?.map((app: any, idx: number) => (
                      <div key={idx} className="text-sm">
                        {app.invoice?.invoice_number} (${app.amount.toFixed(2)})
                      </div>
                    ))}
                  </TableCell>
                  <TableCell>
                    <Badge className={getStatusColor(payment.status)}>
                      {payment.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-xs truncate">{payment.notes || '-'}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {payment.status === 'completed' &&
                        payment.payment_method === 'credit_card' &&
                        payment.processor_transaction_id && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRefund(payment)}
                          >
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                        )}
                      <QuickActionsDropdown actions={getQuickActions(payment)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            No payments found for this member
          </div>
        )}
      </CardContent>
    </Card>
  );
};
