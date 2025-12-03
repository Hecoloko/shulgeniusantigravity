import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";

interface BulkPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaymentRecorded: () => void;
  preselectedMemberId?: string;
}

interface Invoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  status: string;
  campaign?: { name: string } | null;
}

interface Member {
  id: string;
  first_name: string;
  last_name: string;
}

export function BulkPaymentDialog({ open, onOpenChange, onPaymentRecorded, preselectedMemberId }: BulkPaymentDialogProps) {
  const [loading, setLoading] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<string>(preselectedMemberId || "");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedInvoices, setSelectedInvoices] = useState<Record<string, boolean>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [referenceNumber, setReferenceNumber] = useState("");
  const [tab, setTab] = useState<"new" | "payoff">("payoff");
  const [shulId, setShulId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      fetchMembers();
      if (preselectedMemberId) {
        setSelectedMemberId(preselectedMemberId);
      }
    }
  }, [open, preselectedMemberId]);

  useEffect(() => {
    if (selectedMemberId) {
      fetchInvoices(selectedMemberId);
    } else {
      setInvoices([]);
      setSelectedInvoices({});
      setAmounts({});
    }
  }, [selectedMemberId]);

  const fetchMembers = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) return;
      setShulId(userData.shul_id);

      const { data, error } = await supabase
        .from('people')
        .select('id, first_name, last_name')
        .eq('shul_id', userData.shul_id)
        .order('last_name', { ascending: true });

      if (error) throw error;
      setMembers(data || []);
    } catch (error: any) {
      console.error('Error fetching members:', error);
    }
  };

  const fetchInvoices = async (memberId: string) => {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select(`
          id,
          invoice_number,
          invoice_date,
          total_amount,
          amount_paid,
          balance_due,
          status
        `)
        .eq('person_id', memberId)
        .gt('balance_due', 0)
        .order('invoice_date', { ascending: false });

      if (error) throw error;
      
      const invoiceData = data || [];
      setInvoices(invoiceData);
      
      // Pre-select all invoices and set amounts to balance due
      const selected: Record<string, boolean> = {};
      const amts: Record<string, string> = {};
      invoiceData.forEach(inv => {
        selected[inv.id] = true;
        amts[inv.id] = inv.balance_due.toString();
      });
      setSelectedInvoices(selected);
      setAmounts(amts);
    } catch (error: any) {
      console.error('Error fetching invoices:', error);
    }
  };

  const handleToggleInvoice = (invoiceId: string) => {
    setSelectedInvoices(prev => ({
      ...prev,
      [invoiceId]: !prev[invoiceId]
    }));
  };

  const handleAmountChange = (invoiceId: string, value: string) => {
    setAmounts(prev => ({
      ...prev,
      [invoiceId]: value
    }));
  };

  const getTotalAmount = () => {
    return Object.entries(selectedInvoices)
      .filter(([_, isSelected]) => isSelected)
      .reduce((sum, [id]) => {
        const amt = parseFloat(amounts[id] || "0");
        return sum + (isNaN(amt) ? 0 : amt);
      }, 0);
  };

  const handleSubmitPayments = async () => {
    const selectedIds = Object.entries(selectedInvoices)
      .filter(([_, isSelected]) => isSelected)
      .map(([id]) => id);

    if (selectedIds.length === 0) {
      toast.error("Please select at least one invoice");
      return;
    }

    // Validate amounts
    for (const id of selectedIds) {
      const amt = parseFloat(amounts[id] || "0");
      const invoice = invoices.find(i => i.id === id);
      if (isNaN(amt) || amt <= 0) {
        toast.error(`Please enter a valid amount for invoice ${invoice?.invoice_number}`);
        return;
      }
      if (amt > (invoice?.balance_due || 0)) {
        toast.error(`Amount for invoice ${invoice?.invoice_number} exceeds balance due`);
        return;
      }
    }

    try {
      setLoading(true);

      let totalPaid = 0;

      for (const invoiceId of selectedIds) {
        const invoice = invoices.find(i => i.id === invoiceId);
        if (!invoice) continue;

        const paymentAmount = parseFloat(amounts[invoiceId]);
        totalPaid += paymentAmount;

        // Create payment
        const { data: payment, error: paymentError } = await supabase
          .from('payments')
          .insert({
            shul_id: shulId,
            person_id: selectedMemberId,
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
            invoice_id: invoiceId,
            amount: paymentAmount
          });

        if (applicationError) throw applicationError;

        // Update invoice
        const newAmountPaid = (invoice.amount_paid || 0) + paymentAmount;
        const newBalanceDue = (invoice.total_amount || 0) - newAmountPaid;
        const newStatus: "paid" | "partial" | "draft" | "sent" | "overdue" | "cancelled" = 
          newBalanceDue <= 0 ? 'paid' : newBalanceDue < invoice.total_amount ? 'partial' : 'draft';

        const { error: updateError } = await supabase
          .from('invoices')
          .update({
            amount_paid: newAmountPaid,
            balance_due: newBalanceDue,
            status: newStatus
          })
          .eq('id', invoiceId);

        if (updateError) throw updateError;
      }

      // Update member balance
      const { data: currentPerson, error: fetchError } = await supabase
        .from('people')
        .select('balance')
        .eq('id', selectedMemberId)
        .single();

      if (fetchError) throw fetchError;

      const newBalance = (currentPerson.balance || 0) - totalPaid;
      
      const { error: balanceError } = await supabase
        .from('people')
        .update({ balance: newBalance })
        .eq('id', selectedMemberId);

      if (balanceError) throw balanceError;

      toast.success(`${selectedIds.length} payment(s) recorded successfully`);
      onOpenChange(false);
      onPaymentRecorded();
    } catch (error: any) {
      console.error('Error recording payments:', error);
      toast.error(error.message || "Failed to record payments");
    } finally {
      setLoading(false);
    }
  };

  const selectedMember = members.find(m => m.id === selectedMemberId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowLeft className="h-5 w-5 cursor-pointer" onClick={() => onOpenChange(false)} />
            Add Donation / Payment
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
          {/* Member Selection */}
          <div className="space-y-2">
            <Label>Select Person</Label>
            <Select value={selectedMemberId} onValueChange={setSelectedMemberId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a member..." />
              </SelectTrigger>
              <SelectContent>
                {members.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.first_name} {member.last_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Tabs */}
          <Tabs value={tab} onValueChange={(v) => setTab(v as "new" | "payoff")} className="flex-1 overflow-hidden flex flex-col">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="new">NEW DONATION</TabsTrigger>
              <TabsTrigger value="payoff">PAY OFF INVOICES</TabsTrigger>
            </TabsList>

            <TabsContent value="payoff" className="flex-1 overflow-hidden flex flex-col space-y-4">
              {selectedMemberId ? (
                <>
                  {/* Invoice List */}
                  <div className="flex-1 overflow-auto border rounded-lg">
                    <table className="w-full text-sm">
                      <thead className="bg-muted sticky top-0">
                        <tr>
                          <th className="p-3 text-left w-10"></th>
                          <th className="p-3 text-left">Invoice</th>
                          <th className="p-3 text-left">Date</th>
                          <th className="p-3 text-right">Total</th>
                          <th className="p-3 text-right">Paid</th>
                          <th className="p-3 text-right">Balance</th>
                          <th className="p-3 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invoices.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="p-8 text-center text-muted-foreground">
                              No unpaid invoices found
                            </td>
                          </tr>
                        ) : (
                          invoices.map((invoice) => (
                            <tr key={invoice.id} className="border-t hover:bg-muted/50">
                              <td className="p-3">
                                <Checkbox
                                  checked={selectedInvoices[invoice.id] || false}
                                  onCheckedChange={() => handleToggleInvoice(invoice.id)}
                                />
                              </td>
                              <td className="p-3">
                                <div className="text-primary font-medium">
                                  Invoice {invoice.invoice_number}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {invoice.status}
                                </div>
                              </td>
                              <td className="p-3">
                                {format(new Date(invoice.invoice_date), 'MM/dd/yyyy')}
                              </td>
                              <td className="p-3 text-right">
                                ${invoice.total_amount?.toFixed(2)}
                              </td>
                              <td className="p-3 text-right text-primary">
                                ${(invoice.amount_paid || 0).toFixed(2)}
                              </td>
                              <td className="p-3 text-right font-medium">
                                ${invoice.balance_due?.toFixed(2)}
                              </td>
                              <td className="p-3">
                                <div className="flex flex-col">
                                  <span className="text-xs text-muted-foreground">Amount</span>
                                  <div className="flex items-center">
                                    <span className="text-muted-foreground mr-1">$</span>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      max={invoice.balance_due}
                                      value={amounts[invoice.id] || ""}
                                      onChange={(e) => handleAmountChange(invoice.id, e.target.value)}
                                      className="w-20 h-8 text-right"
                                      disabled={!selectedInvoices[invoice.id]}
                                    />
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Payment Details */}
                  <div className="grid grid-cols-3 gap-4 border-t pt-4">
                    <div className="space-y-2">
                      <Label>Payment Method</Label>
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
                      <Label>Payment Date</Label>
                      <Input
                        type="date"
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Reference #</Label>
                      <Input
                        value={referenceNumber}
                        onChange={(e) => setReferenceNumber(e.target.value)}
                        placeholder="Check #, etc."
                      />
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between border-t pt-4">
                    <div className="text-lg font-semibold">
                      Total: ${getTotalAmount().toFixed(2)}
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                      </Button>
                      <Button 
                        onClick={handleSubmitPayments} 
                        disabled={loading || getTotalAmount() === 0}
                        className="bg-gradient-primary"
                      >
                        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Record Payments
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-muted-foreground">
                  Select a member to view their invoices
                </div>
              )}
            </TabsContent>

            <TabsContent value="new" className="space-y-4">
              <div className="text-center py-8 text-muted-foreground">
                New donation feature coming soon
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
