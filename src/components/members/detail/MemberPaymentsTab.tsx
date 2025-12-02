import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface MemberPaymentsTabProps {
  memberId: string;
}

export const MemberPaymentsTab = ({ memberId }: MemberPaymentsTabProps) => {
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<any[]>([]);

  useEffect(() => {
    fetchPayments();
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
    } catch (error: any) {
      console.error('Refund error:', error);
      toast.error(error.message || 'Failed to process refund');
    }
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
                    {payment.status === 'completed' && 
                     payment.payment_method === 'credit_card' && 
                     payment.processor_transaction_id && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRefund(payment)}
                      >
                        <RotateCcw className="h-4 w-4 mr-1" />
                        Refund
                      </Button>
                    )}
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
