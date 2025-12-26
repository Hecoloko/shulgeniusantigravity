import { useState, useEffect, useRef, useCallback } from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import IField from "@cardknox/react-ifields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, CreditCard, Lock, CheckCircle, FileText, AlertCircle, Pencil } from "lucide-react";
import { toast } from "sonner";

interface ShulContext {
  shul: {
    id: string;
    name: string;
  };
}

interface TokenData {
  xToken: string;
  xTokenType: string;
}

interface SolaConfig {
  ifieldsKey: string;
  softwareName: string;
  softwareVersion: string;
}

interface ProcessorInfo {
  id: string;
  type: 'cardknox' | 'stripe';
}

interface InvoiceData {
  id: string;
  invoice_number: string;
  total_amount: number;
  balance_due: number;
  status: string;
  person: {
    id: string;
    first_name: string;
    last_name: string;
    email: string | null;
  };
  items: Array<{
    id: string;
    description: string;
    total_amount: number;
    campaign_id: string | null;
  }>;
}

type PaymentType = "one_time" | "recurring" | "installments";
type PaymentMethod = "credit_card" | "charity_card" | "ach";

export default function ShulPayInvoicePage() {
  const { shul } = useOutletContext<ShulContext>();
  const { invoiceId } = useParams<{ invoiceId: string }>();
  
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Processor config
  const [processorInfo, setProcessorInfo] = useState<ProcessorInfo | null>(null);
  const [solaConfig, setSolaConfig] = useState<SolaConfig | null>(null);

  // Payment type and method
  const [paymentType, setPaymentType] = useState<PaymentType>("one_time");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credit_card");

  // Payment form
  const [cardIssuer, setCardIssuer] = useState("");
  const [cardFieldReady, setCardFieldReady] = useState(false);
  const [cvvFieldReady, setCvvFieldReady] = useState(false);
  const [cardholderName, setCardholderName] = useState("");
  const [zip, setZip] = useState("");
  const [notes, setNotes] = useState("");
  const [saveCard, setSaveCard] = useState(false);
  const [editingAmount, setEditingAmount] = useState(false);
  const [customAmount, setCustomAmount] = useState<number | null>(null);

  // Recurring/Installment options
  const [installmentCount, setInstallmentCount] = useState(3);

  const cardFieldRef = useRef<any>(null);
  const cvvFieldRef = useRef<any>(null);
  
  // Token resolver refs for promise-based flow
  const cardTokenResolverRef = useRef<((token: string) => void) | null>(null);
  const cvvTokenResolverRef = useRef<((token: string) => void) | null>(null);

  useEffect(() => {
    if (invoiceId && shul?.id) {
      fetchInvoice();
    }
  }, [invoiceId, shul?.id]);

  const fetchInvoice = async () => {
    try {
      console.log('Fetching invoice:', invoiceId, 'for shul:', shul.id);
      
      // Fetch invoice with person details
      const { data: invoiceData, error: invoiceError } = await supabase
        .from('invoices')
        .select(`
          id,
          invoice_number,
          total_amount,
          balance_due,
          status,
          person:people!person_id (
            id,
            first_name,
            last_name,
            email
          )
        `)
        .eq('id', invoiceId)
        .eq('shul_id', shul.id)
        .maybeSingle();

      if (invoiceError) {
        console.error('Invoice query error:', invoiceError);
        throw invoiceError;
      }
      
      if (!invoiceData) {
        console.log('Invoice not found for id:', invoiceId);
        setError("Invoice not found");
        setLoading(false);
        return;
      }

      // Fetch invoice items
      const { data: items } = await supabase
        .from('invoice_items')
        .select('id, description, total_amount, campaign_id')
        .eq('invoice_id', invoiceId);

      // Check if already paid
      if (invoiceData.status === 'paid' || (invoiceData.balance_due || 0) <= 0) {
        setError("This invoice has already been paid");
        setLoading(false);
        return;
      }

      setInvoice({
        ...invoiceData,
        person: invoiceData.person as any,
        items: items || [],
      });

      // Pre-fill cardholder name
      if (invoiceData.person) {
        setCardholderName(`${(invoiceData.person as any).first_name} ${(invoiceData.person as any).last_name}`);
      }

      // Fetch processor - use campaign's processor or default
      await fetchProcessor(items?.[0]?.campaign_id || null);

    } catch (err: any) {
      console.error('Error fetching invoice:', err);
      setError("Unable to load invoice");
    } finally {
      setLoading(false);
    }
  };

  const fetchProcessor = async (campaignId: string | null) => {
    try {
      let processorAccountId: string | null = null;
      let processorType: 'cardknox' | 'stripe' | null = null;

      // Try to get campaign's primary processor
      if (campaignId) {
        const { data: campaignProcessor } = await supabase
          .from('campaign_processors')
          .select(`
            processor_account_id,
            processor_account:processor_accounts!processor_account_id(
              id,
              shul_id,
              processor:payment_processors(processor_type)
            )
          `)
          .eq('campaign_id', campaignId)
          .eq('is_primary', true)
          .maybeSingle();

        // Verify processor belongs to this shul
        if (campaignProcessor?.processor_account?.shul_id === shul.id) {
          const type = campaignProcessor.processor_account?.processor?.processor_type;
          if (type === 'cardknox' || type === 'stripe') {
            processorAccountId = campaignProcessor.processor_account_id;
            processorType = type;
          }
        }
      }

      // Fallback to default processor
      if (!processorAccountId) {
        const { data: settings } = await supabase
          .from('settings')
          .select('setting_value')
          .eq('shul_id', shul.id)
          .eq('setting_key', 'default_processor_account_id')
          .maybeSingle();

        if (settings?.setting_value) {
          const settingValue = String(settings.setting_value);
          // Verify processor belongs to this shul
          const { data: processor } = await supabase
            .from('processor_accounts')
            .select('id, shul_id, processor:payment_processors(processor_type)')
            .eq('id', settingValue)
            .maybeSingle();

          if (processor?.shul_id === shul.id) {
            const type = processor?.processor?.processor_type;
            if (type === 'cardknox' || type === 'stripe') {
              processorAccountId = settingValue;
              processorType = type;
            }
          }
        }
      }

      // Last fallback - any active processor for this shul (prefer Cardknox, then Stripe)
      if (!processorAccountId) {
        const { data: anyProcessors } = await supabase
          .from('processor_accounts')
          .select('id, processor:payment_processors(processor_type)')
          .eq('shul_id', shul.id)
          .eq('is_active', true)
          .order('created_at');

        if (anyProcessors && anyProcessors.length > 0) {
          // Prefer Cardknox first
          const cardknoxProcessor = anyProcessors.find(
            p => p.processor?.processor_type === 'cardknox'
          );
          const stripeProcessor = anyProcessors.find(
            p => p.processor?.processor_type === 'stripe'
          );

          if (cardknoxProcessor) {
            processorAccountId = cardknoxProcessor.id;
            processorType = 'cardknox';
          } else if (stripeProcessor) {
            processorAccountId = stripeProcessor.id;
            processorType = 'stripe';
          }
        }
      }

      console.log('Found processor:', processorAccountId, 'type:', processorType);

      if (processorAccountId && processorType) {
        setProcessorInfo({ id: processorAccountId, type: processorType });
        
        // Only fetch Sola config for Cardknox
        if (processorType === 'cardknox') {
          await fetchSolaConfig(processorAccountId);
        }
      }
    } catch (err) {
      console.error('Error fetching processor:', err);
    }
  };

  const fetchSolaConfig = async (processorAccountId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('sola-config', {
        body: { processor_account_id: processorAccountId }
      });

      if (error) throw error;
      if (data?.ifieldsKey) {
        setSolaConfig(data);
      }
    } catch (error: any) {
      console.error('Error fetching Sola config:', error);
    }
  };

  const handleStripeCheckout = async () => {
    if (!invoice || !processorInfo) return;

    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-checkout-session', {
        body: {
          invoiceId: invoice.id,
          processorAccountId: processorInfo.id
        }
      });

      if (error) throw error;

      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No checkout URL returned');
      }
    } catch (error: any) {
      console.error('Stripe checkout error:', error);
      toast.error(error.message || 'Failed to start checkout');
    } finally {
      setSubmitting(false);
    }
  };

  const account = solaConfig ? {
    xKey: solaConfig.ifieldsKey,
    xSoftwareName: solaConfig.softwareName,
    xSoftwareVersion: solaConfig.softwareVersion,
  } : null;

  const iFieldOptions = {
    enableLogging: false,
    autoFormat: true,
    autoFormatSeparator: " ",
    placeholder: "",
    iFieldstyle: {
      width: "100%",
      height: "44px",
      maxHeight: "44px",
      boxSizing: "border-box" as const,
      border: "none",
      borderRadius: "0",
      padding: "10px 14px",
      fontSize: "15px",
      fontFamily: "inherit",
      backgroundColor: "transparent",
      color: "inherit",
      outline: "none",
      overflow: "hidden",
      resize: "none",
      whiteSpace: "nowrap",
      lineHeight: "24px",
    },
  };

  const handleCardToken = useCallback((data: TokenData) => {
    console.log("Card token received:", data.xToken ? "yes" : "no");
    if (cardTokenResolverRef.current && data.xToken) {
      cardTokenResolverRef.current(data.xToken);
      cardTokenResolverRef.current = null;
    }
  }, []);

  const handleCvvToken = useCallback((data: TokenData) => {
    console.log("CVV token received:", data.xToken ? "yes" : "no");
    if (cvvTokenResolverRef.current && data.xToken) {
      cvvTokenResolverRef.current(data.xToken);
      cvvTokenResolverRef.current = null;
    }
  }, []);

  const handleCardUpdate = useCallback((data: any) => {
    if (data.issuer) {
      setCardIssuer(data.issuer);
    }
  }, []);

  const getCardToken = (): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!cardFieldRef.current) {
        reject(new Error("Card field not ready"));
        return;
      }

      cardTokenResolverRef.current = resolve;

      const timeout = setTimeout(() => {
        cardTokenResolverRef.current = null;
        reject(new Error("Card tokenization timed out"));
      }, 10000);

      const originalResolver = cardTokenResolverRef.current;
      cardTokenResolverRef.current = (token: string) => {
        clearTimeout(timeout);
        if (originalResolver) originalResolver(token);
      };

      cardFieldRef.current.getToken();
    });
  };

  const getCvvToken = (): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!cvvFieldRef.current) {
        reject(new Error("CVV field not ready"));
        return;
      }

      cvvTokenResolverRef.current = resolve;

      const timeout = setTimeout(() => {
        cvvTokenResolverRef.current = null;
        reject(new Error("CVV tokenization timed out"));
      }, 10000);

      const originalResolver = cvvTokenResolverRef.current;
      cvvTokenResolverRef.current = (token: string) => {
        clearTimeout(timeout);
        if (originalResolver) originalResolver(token);
      };

      cvvFieldRef.current.getToken();
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!invoice || !processorInfo) {
      toast.error("Payment is not available for this invoice");
      return;
    }

    // For Stripe, redirect to checkout
    if (processorInfo.type === 'stripe') {
      await handleStripeCheckout();
      return;
    }

    // Cardknox flow
    if (!solaConfig) {
      toast.error("Payment configuration not available");
      return;
    }

    if (!cardholderName.trim()) {
      toast.error("Please enter cardholder name");
      return;
    }

    if (!zip.trim()) {
      toast.error("Please enter ZIP code");
      return;
    }

    setSubmitting(true);

    try {
      console.log("Starting tokenization...");

      // Get tokens using promise-based approach
      const [cardToken, cvvToken] = await Promise.all([getCardToken(), getCvvToken()]);

      console.log("Tokens received, processing payment...");

      if (!cardToken) {
        throw new Error("Failed to tokenize card");
      }

      const paymentAmount = customAmount ?? (invoice.balance_due || invoice.total_amount || 0);

      // Process payment
      const { data: paymentResult, error: paymentError } = await supabase.functions.invoke(
        "process-cardknox-payment",
        {
          body: {
            invoice_id: invoice.id,
            amount: paymentAmount,
            processor_account_id: processorInfo.id,
            payment_token: cardToken,
            cvv_token: cvvToken || "",
            name: cardholderName.trim(),
            zip: zip.trim(),
            campaign_id: invoice.items[0]?.campaign_id || null,
            save_card: saveCard,
            notes: notes || undefined,
            payment_type: paymentType,
            installment_count: paymentType === "installments" ? installmentCount : undefined,
          },
        }
      );

      if (paymentError) throw paymentError;

      if (!paymentResult?.success) {
        throw new Error(paymentResult?.error || "Payment failed");
      }

      setPaymentSuccess(true);
      toast.success("Payment successful!");

    } catch (error: any) {
      console.error('Payment error:', error);
      toast.error(error.message || "Failed to process payment");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !shul?.id) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-12">
        <div className="container mx-auto px-4 max-w-md">
          <Card>
            <CardContent className="py-12 text-center">
              <AlertCircle className="h-16 w-16 mx-auto mb-4 text-destructive" />
              <h2 className="text-xl font-bold mb-2">{error}</h2>
              <p className="text-muted-foreground">
                Please contact the organization for assistance.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (paymentSuccess && invoice) {
    return (
      <div className="py-12">
        <div className="container mx-auto px-4 max-w-md">
          <Card>
            <CardContent className="py-12 text-center">
              <CheckCircle className="h-16 w-16 mx-auto mb-4 text-green-500" />
              <h2 className="text-2xl font-bold mb-2">Payment Successful!</h2>
              <p className="text-muted-foreground mb-2">
                Invoice #{invoice.invoice_number} has been paid.
              </p>
              <p className="text-2xl font-bold text-primary mb-4">
                ${(customAmount ?? (invoice.balance_due || invoice.total_amount || 0)).toFixed(2)}
              </p>
              <p className="text-sm text-muted-foreground">
                A receipt will be sent to your email.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!invoice) return null;

  const displayAmount = customAmount ?? (invoice.balance_due || invoice.total_amount || 0);
  const hasProcessor = processorInfo !== null;
  const isCardknox = processorInfo?.type === 'cardknox';
  const isStripe = processorInfo?.type === 'stripe';

  return (
    <div className="py-8">
      <div className="container mx-auto px-4 max-w-lg">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold mb-1">{shul.name}</h1>
          <h2 className="text-3xl font-bold text-primary">PAY INVOICE</h2>
        </div>

        {/* Invoice Info Card */}
        <Card className="border shadow-sm mb-4">
          <CardContent className="p-4">
            <div className="flex justify-between items-center">
              <div>
                <span className="text-lg font-bold text-primary">
                  INVOICE {invoice.invoice_number}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {editingAmount ? (
                  <div className="flex items-center gap-2">
                    <span className="text-lg">$</span>
                    <Input
                      type="number"
                      value={customAmount ?? displayAmount}
                      onChange={(e) => setCustomAmount(parseFloat(e.target.value) || 0)}
                      className="w-24 h-8"
                      step="0.01"
                      min="0"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingAmount(false)}
                    >
                      Done
                    </Button>
                  </div>
                ) : (
                  <>
                    <span className="text-2xl font-bold">${displayAmount.toFixed(2)}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setCustomAmount(displayAmount);
                        setEditingAmount(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>
            </div>
            <p className="text-sm text-muted-foreground">Balance</p>
          </CardContent>
        </Card>

        {/* Payment Type Tabs - Only show for Cardknox */}
        {isCardknox && (
          <Tabs value={paymentType} onValueChange={(v) => setPaymentType(v as PaymentType)} className="mb-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="one_time" className="font-semibold">ONE TIME</TabsTrigger>
              <TabsTrigger value="recurring" className="font-semibold">RECURRING</TabsTrigger>
              <TabsTrigger value="installments" className="font-semibold">INSTALLMENTS</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {/* Installments Options */}
        {isCardknox && paymentType === "installments" && (
          <Card className="border shadow-sm mb-4">
            <CardContent className="p-4">
              <Label className="mb-2 block">Number of Installments</Label>
              <div className="flex gap-2">
                {[3, 6, 12].map((num) => (
                  <Button
                    key={num}
                    type="button"
                    variant={installmentCount === num ? "default" : "outline"}
                    size="sm"
                    onClick={() => setInstallmentCount(num)}
                  >
                    {num} Payments
                  </Button>
                ))}
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                ${(displayAmount / installmentCount).toFixed(2)} per payment
              </p>
            </CardContent>
          </Card>
        )}

        {/* Your Details */}
        <Card className="border shadow-sm mb-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold tracking-wide">YOUR DETAILS</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">First Name *</Label>
                <Input
                  value={invoice.person.first_name}
                  disabled
                  className="bg-muted"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Last Name *</Label>
                <Input
                  value={invoice.person.last_name}
                  disabled
                  className="bg-muted"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Email *</Label>
              <Input
                value={invoice.person.email || ""}
                disabled
                className="bg-muted"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Notes</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes"
                rows={2}
              />
            </div>
          </CardContent>
        </Card>

        {/* Payment Method */}
        {!hasProcessor ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Online payment is not available. Please contact the organization to set up a payment processor.
            </AlertDescription>
          </Alert>
        ) : isStripe ? (
          /* Stripe Payment */
          <Card className="border shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold tracking-wide">PAYMENT</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                You will be redirected to a secure payment page to complete your payment.
              </p>
              <Button
                onClick={handleStripeCheckout}
                className="w-full h-12 text-lg"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Redirecting...
                  </>
                ) : (
                  <>
                    <Lock className="mr-2 h-5 w-5" />
                    Pay ${displayAmount.toFixed(2)} with Stripe
                  </>
                )}
              </Button>
              <p className="text-xs text-center text-muted-foreground mt-4">
                <Lock className="inline h-3 w-3 mr-1" />
                Secure payment processed by Stripe
              </p>
            </CardContent>
          </Card>
        ) : isCardknox && solaConfig ? (
          /* Cardknox Payment */
          <Card className="border shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold tracking-wide">PAYMENT METHOD</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Payment Method Tabs */}
              <Tabs value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)} className="mb-4">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="credit_card" className="text-xs">CREDIT CARD</TabsTrigger>
                  <TabsTrigger value="charity_card" className="text-xs" disabled>CHARITY CARD</TabsTrigger>
                  <TabsTrigger value="ach" className="text-xs" disabled>ACH</TabsTrigger>
                </TabsList>
              </Tabs>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-muted-foreground">Cardholder Name</Label>
                  <Input
                    value={cardholderName}
                    onChange={(e) => setCardholderName(e.target.value)}
                    placeholder="Name on card"
                    className="h-11 bg-muted/30 border-border/50 focus:border-primary/50"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-muted-foreground">Card Number</Label>
                  {account && (
                    <div className="rounded-md overflow-hidden border border-border bg-background h-11">
                      <IField
                        ref={cardFieldRef}
                        type="card"
                        account={account}
                        options={iFieldOptions}
                        onToken={handleCardToken}
                        onUpdate={handleCardUpdate}
                        onLoad={() => {
                          console.log("Card field loaded");
                          setCardFieldReady(true);
                        }}
                        onError={(error: any) => {
                          console.error("Card iField error:", error);
                        }}
                      />
                    </div>
                  )}
                  {cardIssuer && (
                    <p className="text-xs text-muted-foreground capitalize mt-1">Card type: {cardIssuer}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-muted-foreground">CVV</Label>
                    {account && (
                      <div className="rounded-md overflow-hidden border border-border bg-background h-11">
                        <IField
                          ref={cvvFieldRef}
                          type="cvv"
                          account={account}
                          options={iFieldOptions}
                          issuer={cardIssuer}
                          onToken={handleCvvToken}
                          onLoad={() => {
                            console.log("CVV field loaded");
                            setCvvFieldReady(true);
                          }}
                          onError={(error: any) => {
                            console.error("CVV iField error:", error);
                          }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-muted-foreground">ZIP Code</Label>
                    <Input
                      value={zip}
                      onChange={(e) => setZip(e.target.value)}
                      placeholder="12345"
                      className="h-11"
                      maxLength={10}
                      required
                    />
                  </div>
                </div>

                {/* Save Card Option */}
                {(paymentType === "recurring" || paymentType === "installments") && (
                  <div className="flex items-center space-x-2 pt-2">
                    <Checkbox
                      id="save-card"
                      checked={saveCard}
                      onCheckedChange={(checked) => setSaveCard(checked === true)}
                    />
                    <label htmlFor="save-card" className="text-sm text-muted-foreground">
                      Save card for future payments
                    </label>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full h-12 text-lg font-semibold mt-4"
                  disabled={submitting || !cardFieldReady || !cvvFieldReady}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Lock className="mr-2 h-5 w-5" />
                      Pay ${paymentType === "installments" 
                        ? (displayAmount / installmentCount).toFixed(2) 
                        : displayAmount.toFixed(2)}
                    </>
                  )}
                </Button>

                <p className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1">
                  <Lock className="h-3 w-3" />
                  Secure payment processed by Cardknox
                </p>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Payment processor configuration error. Please contact the organization.
            </AlertDescription>
          </Alert>
        )}
      </div>
    </div>
  );
}
