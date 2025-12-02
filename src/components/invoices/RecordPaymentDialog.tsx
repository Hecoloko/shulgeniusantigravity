import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, CreditCard, Banknote } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CardknoxPaymentForm } from "@/components/payments/CardknoxPaymentForm";

interface RecordPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: any;
  onPaymentRecorded: () => void;
}

export function RecordPaymentDialog({ open, onOpenChange, invoice, onPaymentRecorded }: RecordPaymentDialogProps) {
  const [loading, setLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amount, setAmount] = useState(invoice?.balance_due?.toString() || "");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [processorAccounts, setProcessorAccounts] = useState<any[]>([]);
  const [selectedTab, setSelectedTab] = useState("manual");

  useEffect(() => {
    if (open) {
      fetchProcessorAccounts();
    }
  }, [open]);

  const fetchProcessorAccounts = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) return;

      const { data, error } = await supabase
        .from('processor_accounts')
        .select(`
          *,
          payment_processors (
            processor_type,
            name
          )
        `)
        .eq('shul_id', userData.shul_id)
        .eq('is_active', true);

      if (error) throw error;
      setProcessorAccounts(data || []);
    } catch (error: any) {
      console.error('Error fetching processor accounts:', error);
    }
  };

  const handleManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();

    const paymentAmount = parseFloat(amount);
    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      toast.error("Please enter a valid payment amount");
      return;
    }

    if (paymentAmount > invoice.balance_due) {
      toast.error("Payment amount cannot exceed balance due");
      return;
    }

    try {
      setLoading(true);

      // Create payment
      const { data: payment, error: paymentError } = await supabase
        .from('payments')
        .insert({
          shul_id: invoice.shul_id,
          person_id: invoice.person_id,
          amount: paymentAmount,
          payment_date: paymentDate,
          payment_method: paymentMethod,
          reference_number: referenceNumber || null,
          status: 'completed'
        })
        .select()
        .single();

      if (paymentError) throw paymentError;

      // Create payment application
      const { error: applicationError } = await supabase
        .from('payment_applications')
        .insert({
          payment_id: payment.id,
          invoice_id: invoice.id,
          amount: paymentAmount
        });

      if (applicationError) throw applicationError;

      // Update invoice
      const newAmountPaid = (invoice.amount_paid || 0) + paymentAmount;
      const newBalanceDue = (invoice.total_amount || 0) - newAmountPaid;
      const newStatus = newBalanceDue <= 0 ? 'paid' : newBalanceDue < invoice.total_amount ? 'partial' : invoice.status;

      const { error: updateError } = await supabase
        .from('invoices')
        .update({
          amount_paid: newAmountPaid,
          balance_due: newBalanceDue,
          status: newStatus
        })
        .eq('id', invoice.id);

      if (updateError) throw updateError;

      // Update member balance
      const { data: currentPerson, error: fetchError } = await supabase
        .from('people')
        .select('balance')
        .eq('id', invoice.person_id)
        .single();

      if (fetchError) throw fetchError;

      const newBalance = (currentPerson.balance || 0) - paymentAmount;
      
      const { error: balanceError } = await supabase
        .from('people')
        .update({ balance: newBalance })
        .eq('id', invoice.person_id);

      if (balanceError) throw balanceError;

      toast.success("Payment recorded successfully");
      onOpenChange(false);
      onPaymentRecorded();
    } catch (error: any) {
      console.error('Error recording payment:', error);
      toast.error(error.message || "Failed to record payment");
    } finally {
      setLoading(false);
    }
  };

  const handleStripePayment = async () => {
    try {
      setLoading(true);

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error("You must be logged in");
        return;
      }

      // Find Stripe processor account
      const stripeProcessor = processorAccounts.find(p => p.payment_processors?.processor_type === 'stripe');
      
      if (!stripeProcessor) {
        throw new Error('No Stripe processor configured. Please add one in Settings.');
      }

      const response = await supabase.functions.invoke('create-checkout-session', {
        body: { 
          invoiceId: invoice.id,
          processorAccountId: stripeProcessor.id
        },
      });

      if (response.error) throw response.error;

      // Redirect to Stripe Checkout
      if (response.data?.url) {
        window.location.href = response.data.url;
      } else {
        throw new Error('No checkout URL returned');
      }
    } catch (error: any) {
      console.error('Error creating checkout session:', error);
      toast.error(error.message || "Failed to initiate payment");
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record Payment</DialogTitle>
          <DialogDescription>
            Invoice {invoice?.invoice_number} - Balance: ${(invoice?.balance_due || 0).toFixed(2)}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="manual" className="flex items-center gap-2">
              <Banknote className="h-4 w-4" />
              Manual
            </TabsTrigger>
            <TabsTrigger 
              value="stripe" 
              className="flex items-center gap-2"
              disabled={!processorAccounts.some(p => p.payment_processors?.processor_type === 'stripe')}
            >
              <CreditCard className="h-4 w-4" />
              Stripe
            </TabsTrigger>
            <TabsTrigger 
              value="cardknox" 
              className="flex items-center gap-2"
              disabled={!processorAccounts.some(p => p.payment_processors?.processor_type === 'cardknox')}
            >
              <CreditCard className="h-4 w-4" />
              Cardknox
            </TabsTrigger>
          </TabsList>

          <TabsContent value="manual">
            <form onSubmit={handleManualPayment} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="amount">Amount *</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={invoice?.balance_due}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  required
                  disabled={loading}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="payment_date">Payment Date *</Label>
                <Input
                  id="payment_date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="method">Payment Method *</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="check">Check</SelectItem>
                    <SelectItem value="wire">Wire Transfer</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="reference">Reference Number</Label>
                <Input
                  id="reference"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Check number, transaction ID, etc."
                  disabled={loading}
                />
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                  Cancel
                </Button>
                <Button type="submit" disabled={loading} className="bg-gradient-primary">
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Record Payment
                </Button>
              </div>
            </form>
          </TabsContent>

          <TabsContent value="stripe">
            {processorAccounts.find(p => p.payment_processors?.processor_type === 'stripe') ? (
              <div className="space-y-4 py-8">
                <p className="text-center text-muted-foreground">
                  Online payment processing via Stripe
                </p>
                <Button 
                  onClick={handleStripePayment}
                  disabled={loading}
                  className="w-full bg-gradient-primary"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <CreditCard className="mr-2 h-4 w-4" />
                      Pay with Card
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No Stripe processor configured. Please add one in Settings.
              </div>
            )}
          </TabsContent>

          <TabsContent value="cardknox">
            {processorAccounts.find(p => p.payment_processors?.processor_type === 'cardknox') ? (
              <CardknoxPaymentForm
                invoiceId={invoice.id}
                amount={invoice.balance_due}
                processorAccountId={processorAccounts.find(p => p.payment_processors?.processor_type === 'cardknox')?.id}
                onSuccess={() => {
                  onPaymentRecorded();
                  onOpenChange(false);
                }}
                onCancel={() => setSelectedTab("manual")}
              />
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No Cardknox processor configured. Please add one in Settings.
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
