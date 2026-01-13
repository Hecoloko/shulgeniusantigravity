import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface AddSubscriptionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string;
  onSubscriptionAdded: () => void;
}

const FREQUENCIES = [
  { value: "monthly", label: "Monthly" },
  { value: "monthly_hebrew", label: "Monthly (Hebrew)" },
  { value: "weekly", label: "Weekly" },
  { value: "daily", label: "Daily" },
  { value: "quarterly", label: "Quarterly" },
  { value: "annual", label: "Annual" },
];

const DURATION_OPTIONS = [
  { value: "indefinitely", label: "Indefinitely" },
  { value: "12", label: "12 Months" },
  { value: "6", label: "6 Months" },
  { value: "custom", label: "Custom" },
];

const INSTALLMENT_OPTIONS = [
  { value: "3", label: "3 Payments" },
  { value: "6", label: "6 Payments" },
  { value: "12", label: "12 Payments" },
  { value: "custom", label: "Custom" },
];

const BILLING_TYPE_OPTIONS = [
  { value: "invoiced", label: "Invoiced", description: "Generate invoices for manual payment" },
  { value: "recurring_cc", label: "Auto CC", description: "Charge saved card automatically" },
];

export function AddSubscriptionDialog({ open, onOpenChange, memberId, onSubscriptionAdded }: AddSubscriptionDialogProps) {
  const [loading, setLoading] = useState(false);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState("");
  const [subscriptionName, setSubscriptionName] = useState("");
  const [amount, setAmount] = useState("");
  const [subscriptionType, setSubscriptionType] = useState("recurring");
  const [billingType, setBillingType] = useState("invoiced");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("");

  // Recurring options
  const [frequency, setFrequency] = useState("monthly");
  const [duration, setDuration] = useState("indefinitely");
  const [customDuration, setCustomDuration] = useState("12");

  // Installment options
  const [installmentCount, setInstallmentCount] = useState("3");
  const [customInstallments, setCustomInstallments] = useState("6");
  const [installmentFrequency, setInstallmentFrequency] = useState("monthly");

  const [startDate, setStartDate] = useState("");

  useEffect(() => {
    if (open) {
      fetchCampaigns();
      fetchPaymentMethods();
      const today = new Date().toISOString().split('T')[0];
      setStartDate(today);
    }
  }, [open]);

  const fetchCampaigns = async () => {
    try {
      const { data, error } = await supabase
        .from('campaigns')
        .select('id, name, campaign_type')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setCampaigns(data || []);
    } catch (error: any) {
      console.error('Error fetching campaigns:', error);
      toast.error('Failed to load campaigns');
    }
  };

  const fetchPaymentMethods = async () => {
    try {
      const { data, error } = await supabase
        .from('sola_payment_methods')
        .select('id, brand, last4, label, cardholder_name, sola_payment_method_id, is_default')
        .eq('person_id', memberId)
        .eq('status', 'active')
        .order('is_default', { ascending: false });

      if (error) throw error;
      setPaymentMethods(data || []);

      // Auto-select default payment method
      const defaultMethod = (data || []).find(m => m.is_default);
      if (defaultMethod) {
        setSelectedPaymentMethod(defaultMethod.id);
      }
    } catch (error: any) {
      console.error('Error fetching payment methods:', error);
    }
  };

  const calculateNextBilling = (start: string, freq: string) => {
    const date = new Date(start);
    switch (freq) {
      case 'daily':
        date.setDate(date.getDate() + 1);
        break;
      case 'weekly':
        date.setDate(date.getDate() + 7);
        break;
      case 'monthly':
      case 'monthly_hebrew':
        date.setMonth(date.getMonth() + 1);
        break;
      case 'quarterly':
        date.setMonth(date.getMonth() + 3);
        break;
      case 'annual':
        date.setFullYear(date.getFullYear() + 1);
        break;
    }
    return date.toISOString().split('T')[0];
  };

  const calculateEndDate = (start: string, freq: string, durationMonths: number | null) => {
    if (durationMonths === null) return null; // Indefinitely
    const date = new Date(start);
    date.setMonth(date.getMonth() + durationMonths);
    return date.toISOString().split('T')[0];
  };

  const getPaymentPerInstallment = () => {
    if (!amount) return "0.00";
    const numInstallments = installmentCount === "custom"
      ? parseInt(customInstallments) || 1
      : parseInt(installmentCount);
    return (parseFloat(amount) / numInstallments).toFixed(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedCampaign || !subscriptionName || !amount || parseFloat(amount) <= 0) {
      toast.error("Please fill in all required fields");
      return;
    }

    if (billingType === 'recurring_cc' && !selectedPaymentMethod) {
      toast.error("Please select a payment method for automatic CC billing");
      return;
    }

    try {
      setLoading(true);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) throw new Error("No shul associated with user");

      const actualFrequency = subscriptionType === 'installments' ? installmentFrequency : frequency;
      const durationMonths = subscriptionType === 'recurring'
        ? (duration === 'indefinitely' ? null : (duration === 'custom' ? parseInt(customDuration) : parseInt(duration)))
        : null;
      const numInstallments = subscriptionType === 'installments'
        ? (installmentCount === 'custom' ? parseInt(customInstallments) : parseInt(installmentCount))
        : null;

      const selectedMethodDetails = paymentMethods.find(m => m.id === selectedPaymentMethod);

      const { data: newSub, error } = await supabase
        .from('subscriptions')
        .insert({
          shul_id: userData.shul_id,
          person_id: memberId,
          campaign_id: selectedCampaign,
          subscription_name: subscriptionName,
          amount: parseFloat(amount),
          frequency: actualFrequency,
          start_date: startDate,
          next_billing_date: calculateNextBilling(startDate, actualFrequency),
          end_date: durationMonths ? calculateEndDate(startDate, actualFrequency, durationMonths) : null,
          number_of_installments: numInstallments,
          installments_paid: 0,
          total_amount: numInstallments ? parseFloat(amount) : null,
          type: subscriptionType,
          billing_type: billingType,
          payment_method_id: null, // Avoid FK violation (using Sola/Cardknox)
          status: 'active',
          metadata: {
            subscription_type: subscriptionType,
            duration: duration,
            custom_duration: customDuration,
            saved_card: billingType === 'recurring_cc' && selectedMethodDetails ? {
              token: selectedMethodDetails.sola_payment_method_id,
              brand: selectedMethodDetails.brand,
              last4: selectedMethodDetails.last4,
              cardholder_name: selectedMethodDetails.cardholder_name
            } : null
          }
        }).select('id').single(); // Select the ID of the newly inserted subscription

      if (error) throw error;

      // Trigger invoice generation (will only generate if start_date <= today)
      // We use the Edge Function because it handles both Invoice generation AND Payment Processing
      if (new Date(startDate) <= new Date()) {
        try {
          await supabase.functions.invoke('process-recurring-billing', {
            body: { subscription_id: newSub.id }
          });
          toast.success("Processed initial billing");
        } catch (genError) {
          console.error("Error generating initial invoice:", genError);
          // Don't block success - background process will pick it up
        }
      }
      toast.success("Subscription added successfully");

      // Reset form
      setSelectedCampaign("");
      setSubscriptionName(""); // Will be auto-set when campaign is selected
      setAmount("");
      setSubscriptionType("recurring");
      setBillingType("invoiced");
      setSelectedPaymentMethod("");
      setFrequency("monthly");
      setDuration("indefinitely");
      setInstallmentCount("3");

      onOpenChange(false);
      onSubscriptionAdded();
    } catch (error: any) {
      console.error('Error creating subscription:', error);
      toast.error(error.message || "Failed to create subscription");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Subscription</DialogTitle>
          <DialogDescription>
            Set up recurring membership dues, pledges, or installment payments
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="campaign">Campaign *</Label>
            <Select value={selectedCampaign} onValueChange={(val) => {
              setSelectedCampaign(val);
              const campaign = campaigns.find(c => c.id === val);
              if (campaign) setSubscriptionName(campaign.name);
            }}>
              <SelectTrigger>
                <SelectValue placeholder="Select campaign" />
              </SelectTrigger>
              <SelectContent>
                {campaigns.map(campaign => (
                  <SelectItem key={campaign.id} value={campaign.id}>
                    {campaign.name} ({campaign.campaign_type})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>



          <div className="space-y-2">
            <Label htmlFor="amount">Total Amount *</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
              <Input
                id="amount"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="pl-8"
                disabled={loading}
              />
            </div>
          </div>

          {/* Payment Type Selection */}
          <div className="space-y-2">
            <Label>Payment Type</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={subscriptionType === "recurring" ? "default" : "outline"}
                onClick={() => setSubscriptionType("recurring")}
                className="h-10"
              >
                Recurring
              </Button>
              <Button
                type="button"
                variant={subscriptionType === "installments" ? "default" : "outline"}
                onClick={() => setSubscriptionType("installments")}
                className="h-10"
              >
                Installments
              </Button>
            </div>
          </div>

          {/* Billing Type Selection */}
          <div className="space-y-2">
            <Label>Billing Method</Label>
            <div className="grid grid-cols-2 gap-2">
              {BILLING_TYPE_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
                  variant={billingType === opt.value ? "default" : "outline"}
                  onClick={() => setBillingType(opt.value)}
                  className="h-10 flex flex-col items-center justify-center"
                >
                  <span>{opt.label}</span>
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {billingType === 'recurring_cc'
                ? 'Card will be charged automatically on billing date'
                : 'Invoice will be generated for manual payment'}
            </p>
          </div>

          {/* Payment Method Selection for Auto CC */}
          {billingType === 'recurring_cc' && (
            <div className="space-y-2 animate-in fade-in duration-200">
              <Label>Payment Method *</Label>
              {paymentMethods.length > 0 ? (
                <Select value={selectedPaymentMethod} onValueChange={setSelectedPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select saved card" />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentMethods.map(method => (
                      <SelectItem key={method.id} value={method.id}>
                        {method.brand?.toUpperCase()} •••• {method.last4}
                        {method.cardholder_name ? ` - ${method.cardholder_name}` : (method.label && ` - ${method.label}`)}
                        {method.is_default && ' (Default)'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm text-muted-foreground bg-muted/50 rounded p-3 text-center">
                  No saved payment methods. Add a card in the Payment Methods tab first.
                </p>
              )}
            </div>
          )}

          {/* Recurring Options */}
          {subscriptionType === "recurring" && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="space-y-2">
                <Label>Frequency</Label>
                <div className="grid grid-cols-3 gap-2">
                  {FREQUENCIES.slice(0, 3).map((freq) => (
                    <Button
                      key={freq.value}
                      type="button"
                      variant={frequency === freq.value ? "default" : "outline"}
                      onClick={() => setFrequency(freq.value)}
                      className="h-9 text-xs"
                    >
                      {freq.label}
                    </Button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {FREQUENCIES.slice(3).map((freq) => (
                    <Button
                      key={freq.value}
                      type="button"
                      variant={frequency === freq.value ? "default" : "outline"}
                      onClick={() => setFrequency(freq.value)}
                      className="h-9 text-xs"
                    >
                      {freq.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Duration</Label>
                <div className="grid grid-cols-4 gap-2">
                  {DURATION_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      type="button"
                      variant={duration === opt.value ? "default" : "outline"}
                      onClick={() => setDuration(opt.value)}
                      className="h-9 text-xs"
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
                {duration === "custom" && (
                  <div className="pt-2">
                    <Select value={customDuration} onValueChange={setCustomDuration}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => (
                          <SelectItem key={n} value={n.toString()}>{n} months</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Installment Options */}
          {subscriptionType === "installments" && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="space-y-2">
                <Label>Number of Payments</Label>
                <div className="grid grid-cols-4 gap-2">
                  {INSTALLMENT_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      type="button"
                      variant={installmentCount === opt.value ? "default" : "outline"}
                      onClick={() => setInstallmentCount(opt.value)}
                      className="h-9 text-xs"
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
                {installmentCount === "custom" && (
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Number</Label>
                      <Select value={customInstallments} onValueChange={setCustomInstallments}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => (
                            <SelectItem key={n} value={n.toString()}>{n}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Frequency</Label>
                      <Select value={installmentFrequency} onValueChange={setInstallmentFrequency}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="monthly">Monthly</SelectItem>
                          <SelectItem value="monthly_hebrew">Monthly (Hebrew)</SelectItem>
                          <SelectItem value="weekly">Weekly</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>
              {amount && (
                <p className="text-sm text-muted-foreground bg-muted/50 rounded p-2 text-center">
                  <span className="font-semibold">${getPaymentPerInstallment()}</span> per payment
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="start_date">Start Date *</Label>
            <Input
              id="start_date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-gradient-primary">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add Subscription
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}