import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface InvoiceDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: any;
  onInvoiceUpdated: () => void;
}

export function InvoiceDetailDialog({ open, onOpenChange, invoice, onInvoiceUpdated }: InvoiceDetailDialogProps) {
  const [loading, setLoading] = useState(true);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);

  useEffect(() => {
    if (open && invoice) {
      fetchDetails();
    }
  }, [open, invoice]);

  const fetchDetails = async () => {
    try {
      const [itemsRes, paymentsRes] = await Promise.all([
        supabase
          .from('invoice_items')
          .select('*')
          .eq('invoice_id', invoice.id),
        supabase
          .from('payment_applications')
          .select(`
            *,
            payments (*)
          `)
          .eq('invoice_id', invoice.id)
      ]);

      if (itemsRes.error) throw itemsRes.error;
      if (paymentsRes.error) throw paymentsRes.error;

      setItems(itemsRes.data || []);
      setPayments(paymentsRes.data || []);
    } catch (error: any) {
      console.error('Error fetching invoice details:', error);
      toast.error('Failed to load invoice details');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAsPaid = async () => {
    try {
      setMarkingPaid(true);

      const balanceDue = invoice.balance_due || 0;
      if (balanceDue <= 0) {
        toast.error('Invoice is already paid');
        return;
      }

      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Get user's shul
      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData) throw new Error('User data not found');

      // Create manual payment record
      const { data: payment, error: paymentError } = await supabase
        .from('payments')
        .insert({
          shul_id: userData.shul_id,
          person_id: invoice.person_id,
          amount: balanceDue,
          payment_method: 'other',
          payment_date: new Date().toISOString().split('T')[0],
          status: 'completed',
          notes: 'Marked as paid by admin',
        })
        .select()
        .single();

      if (paymentError) throw paymentError;

      // Apply payment to invoice
      const { error: applicationError } = await supabase
        .from('payment_applications')
        .insert({
          payment_id: payment.id,
          invoice_id: invoice.id,
          amount: balanceDue,
        });

      if (applicationError) throw applicationError;

      // Update invoice status
      const { error: invoiceError } = await supabase
        .from('invoices')
        .update({
          amount_paid: (invoice.amount_paid || 0) + balanceDue,
          balance_due: 0,
          status: 'paid',
        })
        .eq('id', invoice.id);

      if (invoiceError) throw invoiceError;

      // Update member balance
      const { data: person } = await supabase
        .from('people')
        .select('balance')
        .eq('id', invoice.person_id)
        .single();

      if (person) {
        await supabase
          .from('people')
          .update({ balance: (person.balance || 0) - balanceDue })
          .eq('id', invoice.person_id);
      }

      toast.success('Invoice marked as paid');
      onInvoiceUpdated();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Error marking invoice as paid:', error);
      toast.error(error.message || 'Failed to mark invoice as paid');
    } finally {
      setMarkingPaid(false);
    }
  };

  if (loading) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle>Invoice {invoice.invoice_number}</DialogTitle>
              <DialogDescription>
                View invoice details and payment history
              </DialogDescription>
            </div>
            {invoice.status !== 'paid' && invoice.balance_due > 0 && (
              <Button
                onClick={handleMarkAsPaid}
                disabled={markingPaid}
                className="bg-green-600 hover:bg-green-700"
              >
                {markingPaid ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Mark as Paid
                  </>
                )}
              </Button>
            )}

            <Button
              variant="outline"
              size="icon"
              className="ml-2"
              onClick={async () => {
                try {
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
                    shulName: "Organization", // Ideally fetch this from context or props if available
                  });
                } catch (e) {
                  toast.error("Failed to print PDF");
                }
              }}
            >
              <Printer className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="space-y-6">
          {/* Invoice Info */}
          <Card>
            <CardHeader>
              <CardTitle>Invoice Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Member</p>
                  <p className="font-medium">
                    {invoice.people?.first_name} {invoice.people?.last_name}
                  </p>
                  {invoice.people?.email && (
                    <p className="text-sm text-muted-foreground">{invoice.people.email}</p>
                  )}
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  <Badge variant={invoice.status === 'paid' ? 'default' : 'secondary'}>
                    {invoice.status?.toUpperCase()}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Invoice Date</p>
                  <p className="font-medium">
                    {new Date(invoice.invoice_date).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Due Date</p>
                  <p className="font-medium">
                    {invoice.due_date
                      ? new Date(invoice.due_date).toLocaleDateString()
                      : 'N/A'}
                  </p>
                </div>
              </div>
              {invoice.notes && (
                <div className="pt-4">
                  <p className="text-sm text-muted-foreground">Notes</p>
                  <p className="font-medium">{invoice.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Line Items */}
          <Card>
            <CardHeader>
              <CardTitle>Line Items</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Unit Price</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.description}</TableCell>
                      <TableCell>{item.quantity}</TableCell>
                      <TableCell>${(item.unit_price || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">
                        ${(item.total_amount || 0).toFixed(2)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex justify-end pt-4 border-t mt-4">
                <div className="space-y-2 w-64">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>${(invoice.subtotal || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-lg">
                    <span>Total:</span>
                    <span>${(invoice.total_amount || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-green-600">
                    <span>Paid:</span>
                    <span>-${(invoice.amount_paid || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-lg border-t pt-2">
                    <span>Balance Due:</span>
                    <span className="text-red-600">${(invoice.balance_due || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment History */}
          {payments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Payment History</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell>
                          {new Date(payment.payments.payment_date).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="capitalize">
                          {payment.payments.payment_method || 'N/A'}
                        </TableCell>
                        <TableCell>
                          {payment.payments.reference_number || '-'}
                        </TableCell>
                        <TableCell className="text-right text-green-600 font-medium">
                          ${(payment.amount || 0).toFixed(2)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
