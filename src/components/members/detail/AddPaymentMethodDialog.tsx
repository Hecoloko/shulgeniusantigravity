import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, CreditCard, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface AddPaymentMethodDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string;
  onPaymentMethodAdded: () => void;
}

export function AddPaymentMethodDialog({
  open,
  onOpenChange,
  memberId,
  onPaymentMethodAdded
}: AddPaymentMethodDialogProps) {
  const [loading, setLoading] = useState(false);
  const [processorAccounts, setProcessorAccounts] = useState<any[]>([]);
  const [selectedProcessor, setSelectedProcessor] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [last4, setLast4] = useState("");
  const [brand, setBrand] = useState("visa");
  const [expMonth, setExpMonth] = useState("");
  const [expYear, setExpYear] = useState("");
  const [isDefault, setIsDefault] = useState(false);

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
          id, 
          account_name,
          processor:payment_processors(processor_type)
        `)
        .eq('shul_id', userData.shul_id)
        .eq('is_active', true);

      if (error) throw error;

      // Filter to only Cardknox processors
      const cardknoxProcessors = (data || []).filter(
        p => p.processor?.processor_type === 'cardknox'
      );
      setProcessorAccounts(cardknoxProcessors);

      if (cardknoxProcessors.length === 1) {
        setSelectedProcessor(cardknoxProcessors[0].id);
      }
    } catch (error: any) {
      console.error('Error fetching processor accounts:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedProcessor || !cardholderName || !last4 || !expMonth || !expYear) {
      toast.error("Please fill in all required fields");
      return;
    }

    if (last4.length !== 4 || !/^\d{4}$/.test(last4)) {
      toast.error("Last 4 digits must be exactly 4 numbers");
      return;
    }

    const month = parseInt(expMonth);
    const year = parseInt(expYear);

    if (month < 1 || month > 12) {
      toast.error("Invalid expiration month");
      return;
    }

    const currentYear = new Date().getFullYear();
    if (year < currentYear || year > currentYear + 20) {
      toast.error("Invalid expiration year");
      return;
    }

    try {
      setLoading(true);

      // If this is set as default, remove default from other payment methods
      if (isDefault) {
        await supabase
          .from('payment_methods')
          .update({ is_default: false })
          .eq('person_id', memberId);
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("User not authenticated.");
        setLoading(false);
        return;
      }

      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (userError || !userData?.shul_id) {
        toast.error("Could not retrieve shul ID.");
        setLoading(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();

      const { data, error } = await supabase.functions.invoke('sola-methods', {
        body: {
          action: 'add_payment_method',
          person_id: memberId,
          shul_id: userData.shul_id,
          processor_account_id: selectedProcessor,
          // Note: The original instruction snippet included 'token: token'.
          // As 'token' is not defined in this context (we're manually entering card details, not using a payment token),
          // and the primary instruction was to add 'user_token', I'm omitting 'token: token'.
          // If a payment token is intended, it would need to be generated first.
          token_type: 'cc', // Assuming 'cc' for credit card
          exp: `${expMonth}${expYear.toString().slice(-2)}`, // Format MMYY
          last4: last4,
          brand: brand,
          label: `${brand} ending in ${last4}`,
          cardholder_name: cardholderName,
          is_default: isDefault,
          user_token: session?.access_token // Explicitly pass token
        }
      });

      if (error) throw error;

      toast.success("Payment method added successfully");

      // Reset form
      setCardholderName("");
      setLast4("");
      setBrand("visa");
      setExpMonth("");
      setExpYear("");
      setIsDefault(false);

      onOpenChange(false);
      onPaymentMethodAdded();
    } catch (error: any) {
      console.error('Error adding payment method:', error);
      toast.error(error.message || "Failed to add payment method");
    } finally {
      setLoading(false);
    }
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 15 }, (_, i) => currentYear + i);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Add Payment Method
          </DialogTitle>
          <DialogDescription>
            Add a saved card for this member for recurring billing
          </DialogDescription>
        </DialogHeader>

        <Alert className="bg-muted/50">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">
            This creates a card reference for manual entry. For full tokenization,
            use the online payment form which securely captures card details.
          </AlertDescription>
        </Alert>

        <form onSubmit={handleSubmit} className="space-y-4">
          {processorAccounts.length > 1 && (
            <div className="space-y-2">
              <Label>Payment Processor *</Label>
              <Select value={selectedProcessor} onValueChange={setSelectedProcessor}>
                <SelectTrigger>
                  <SelectValue placeholder="Select processor" />
                </SelectTrigger>
                <SelectContent>
                  {processorAccounts.map(processor => (
                    <SelectItem key={processor.id} value={processor.id}>
                      {processor.account_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="cardholder_name">Cardholder Name *</Label>
            <Input
              id="cardholder_name"
              value={cardholderName}
              onChange={(e) => setCardholderName(e.target.value)}
              placeholder="John Doe"
              disabled={loading}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="brand">Card Brand *</Label>
              <Select value={brand} onValueChange={setBrand}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="visa">Visa</SelectItem>
                  <SelectItem value="mastercard">Mastercard</SelectItem>
                  <SelectItem value="amex">American Express</SelectItem>
                  <SelectItem value="discover">Discover</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="last4">Last 4 Digits *</Label>
              <Input
                id="last4"
                value={last4}
                onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="1234"
                maxLength={4}
                disabled={loading}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="exp_month">Exp. Month *</Label>
              <Select value={expMonth} onValueChange={setExpMonth}>
                <SelectTrigger>
                  <SelectValue placeholder="MM" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <SelectItem key={m} value={m.toString()}>
                      {m.toString().padStart(2, '0')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="exp_year">Exp. Year *</Label>
              <Select value={expYear} onValueChange={setExpYear}>
                <SelectTrigger>
                  <SelectValue placeholder="YYYY" />
                </SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y} value={y.toString()}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is_default"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 rounded border-input"
            />
            <Label htmlFor="is_default" className="text-sm font-normal cursor-pointer">
              Set as default payment method
            </Label>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || processorAccounts.length === 0}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add Card
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}