import { useState, useEffect, useRef, useCallback } from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { CardknoxPaymentForm } from "@/components/payments/CardknoxPaymentForm";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, CreditCard, Lock, CheckCircle, AlertCircle, Pencil } from "lucide-react";
import { toast } from "sonner";

interface ShulContext {
  shul: {
    id: string;
    name: string;
    slug: string;
  };
}

interface TokenData {
  xToken: string;
  xTokenType: string;
}

interface InvoiceData {
  invoice: {
    id: string;
    invoice_number: string;
    total_amount: number;
    amount_paid: number;
    balance_due: number;
    status: string;
    shul_id: string;
    person_id: string;
  };
  shul: {
    id: string;
    name: string;
    slug: string;
    logo_url?: string;
  };
  person_name?: string;
  items: Array<{
    id: string;
    description: string;
    total_amount: number;
    campaign_id: string | null;
  }>;
  processor?: {
    id: string;
    type: 'cardknox' | 'stripe';
    settings?: any;
    account_name: string;
  };
  campaign?: {
    name: string;
  };
}

type PaymentType = "one_time" | "recurring" | "installments";
type PaymentMethod = "credit_card" | "charity_card" | "ach";

export default function ShulPayInvoicePage() {
  const { shul: contextShul } = useOutletContext<ShulContext>();
  const { token } = useParams<{ token: string }>();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const [data, setData] = useState<InvoiceData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Editable Amount State
  const [customAmount, setCustomAmount] = useState<number | null>(null);
  const [editingAmount, setEditingAmount] = useState(false);
  const [notes, setNotes] = useState("");

  // Payment Options
  const [paymentType, setPaymentType] = useState<PaymentType>("one_time");
  const [installmentCount, setInstallmentCount] = useState(3);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credit_card"); // For UI tabs
  const [saveCard, setSaveCard] = useState(false);

  // Cardknox Form Ref
  const cardknoxFormRef = useRef<any>(null);

  useEffect(() => {
    if (token) {
      fetchInvoiceData();
    }
  }, [token]);

  const fetchInvoiceData = async () => {
    try {
      setLoading(true);
      console.log('Fetching public invoice with token:', token);

      console.log('Fetching public invoice with token:', token);

      const { data: result, error: rpcError } = await supabase.rpc('get_public_invoice', {
        token: token
      });

      if (rpcError) throw rpcError;

      if (!result) {
        setError("Invoice not found or expired.");
        setLoading(false);
        return;
      }

      // Validate shul match if inside shul context
      // (Optional security check, though token is unique globally)
      if (contextShul && result.shul.id !== contextShul.id) {
        console.warn("Invoice shul mismatch", result.shul, contextShul);
        // We could block, or just redirect?
        // For now, let's assume if they have the token, they can view it.
      }

      console.log("Invoice Loaded:", result);
      setData(result as InvoiceData);

    } catch (err: any) {
      console.error('Error fetching invoice:', err);
      setError("Unable to load invoice details.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!data || !data.invoice) return;

    // Validate Amount
    const payAmount = customAmount ?? data.invoice.balance_due;
    if (payAmount <= 0) {
      toast.error("Invalid payment amount");
      return;
    }

    if (!data.processor) {
      toast.error("No payment processor available.");
      return;
    }

    setSubmitting(true);

    try {
      // Prepare Payment Token
      let cardTok = "";
      let cvvTok = "";
      let paymentZip = "";
      let paymentName = "";

      if (data.processor.type === 'cardknox') {
        if (!cardknoxFormRef.current) {
          toast.error("Payment form not initialized");
          setSubmitting(false);
          return;
        }
        const tokens = await cardknoxFormRef.current.getTokens();
        cardTok = tokens.cardToken;
        cvvTok = tokens.cvvToken;
        paymentName = tokens.cardholderName;
        paymentZip = tokens.zip;
      } else if (data.processor.type === 'stripe') {
        // Stripe logic (TBD if we use Elements or Checkout)
        // Existing logic redirection...
        toast.error("Stripe integration for invoice page pending update.");
        setSubmitting(false);
        return;
      }

      const res = await supabase.functions.invoke('process-invoice-payment', {
        body: {
          invoice_token: token,
          amount: payAmount,
          payment_token: cardTok,
          cvv_token: cvvTok,
          cardholder_name: paymentName,
          zip: paymentZip,
          email: "", // We could ask for email if missing? Assuming invoice person has it.
          processor_account_id: data.processor.id,
          notes: notes,
          payment_type: paymentType,
          installment_count: paymentType === 'installments' ? installmentCount : undefined,
          save_card: saveCard
        }
      });

      const { data: payRes, error: payErr } = res;

      if (payErr) {
        // Need to parse detailed error
        let msg = payErr.message;
        try {
          const json = await payErr.context.json();
          if (json.error) msg = json.error;
        } catch { }
        throw new Error(msg || "Payment failed");
      }

      if (!payRes?.success) {
        throw new Error(payRes?.error || "Payment failed");
      }

      setPaymentSuccess(true);
      toast.success("Payment Received! Thank you.");

    } catch (err: any) {
      console.error("Payment Error:", err);
      toast.error(err.message || "Payment Failed");
    } finally {
      setSubmitting(false);
    }
  };

  // -- Render Logic --

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="py-12 px-4 max-w-md mx-auto">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error || "Invoice not found"}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const { invoice, person_name, shul, processor } = data;
  const payAmount = customAmount ?? invoice.balance_due;

  if (paymentSuccess) {
    return (
      <div className="py-12 container mx-auto px-4 max-w-md">
        <Card>
          <CardContent className="py-12 text-center">
            <CheckCircle className="h-16 w-16 mx-auto mb-4 text-green-500" />
            <h2 className="text-2xl font-bold mb-2">Payment Successful!</h2>
            <p className="text-muted-foreground mb-4">
              Thank you for your payment of ${payAmount.toFixed(2)}.
            </p>
            <p className="text-sm text-muted-foreground">
              Your new balance is ${(data.invoice.balance_due - payAmount).toFixed(2)}.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isCardknox = processor?.type === 'cardknox';

  return (
    <div className="py-8 bg-gray-50 min-h-screen">
      <div className="container mx-auto px-4 max-w-lg">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold mb-1">{shul.name}</h1>
          <h2 className="text-3xl font-bold text-primary">SECURE PAYMENT</h2>
        </div>

        {/* Invoice Summary */}
        <Card className="border shadow-sm mb-6">
          <CardHeader className="pb-2 bg-muted/20">
            <div className="flex justify-between items-center">
              <CardTitle className="text-base">Invoice #{invoice.invoice_number}</CardTitle>
              <span className={`px-2 py-1 rounded-full text-xs font-medium uppercase ${invoice.status === 'paid' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                {invoice.status}
              </span>
            </div>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b">
              <span className="text-muted-foreground">Billed To</span>
              <span className="font-medium">{person_name || "Guest"}</span>
            </div>
            <div className="flex justify-between items-center pb-2 border-b">
              <span className="text-muted-foreground">Original Total</span>
              <span>${invoice.total_amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg">Pay Amount</span>
                {!editingAmount && (
                  <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setCustomAmount(invoice.balance_due); setEditingAmount(true); }}>
                    <Pencil className="h-3 w-3" />
                  </Button>
                )}
              </div>
              {editingAmount ? (
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold">$</span>
                  <Input
                    type="number"
                    className="w-24 h-8 font-bold text-right"
                    value={customAmount ?? 0}
                    onChange={e => setCustomAmount(parseFloat(e.target.value))}
                    onBlur={() => setEditingAmount(false)}
                    autoFocus
                  />
                </div>
              ) : (
                <span className="text-2xl font-bold text-primary">${payAmount.toFixed(2)}</span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Payment Form */}
        <Card className="border shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-primary" /> Payment Method
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {processor ? (
              <>
                {isCardknox && (
                  <CardknoxPaymentForm
                    ref={cardknoxFormRef}
                    processorAccountId={processor.id}
                    disabled={submitting}
                  />
                )}

                <div className="space-y-2">
                  <Label>Notes (Optional)</Label>
                  <Textarea
                    placeholder="Add a note..."
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    className="resize-none h-20"
                  />
                </div>

                <Button
                  className="w-full h-12 text-lg font-bold bg-primary hover:bg-primary/90 mt-4"
                  onClick={handleSubmit}
                  disabled={submitting || payAmount <= 0}
                >
                  {submitting ? <Loader2 className="animate-spin mr-2" /> : <CreditCard className="mr-2" />}
                  Pay ${payAmount.toFixed(2)}
                </Button>

                <div className="flex justify-center items-center gap-1 text-xs text-muted-foreground mt-4">
                  <Lock className="h-3 w-3" />
                  <span>Secure transaction via {processor.account_name}</span>
                </div>
              </>
            ) : (
              <Alert variant="destructive">
                <AlertDescription>Payment processing unavailable.</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
