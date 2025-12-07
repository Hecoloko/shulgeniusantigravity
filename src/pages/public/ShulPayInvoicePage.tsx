import { useState, useEffect, useRef } from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import IField from "@cardknox/react-ifields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, CreditCard, Lock, CheckCircle, FileText, AlertCircle } from "lucide-react";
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

export default function ShulPayInvoicePage() {
  const { shul } = useOutletContext<ShulContext>();
  const { invoiceId } = useParams<{ invoiceId: string }>();
  
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Processor config
  const [processorId, setProcessorId] = useState<string | null>(null);
  const [solaConfig, setSolaConfig] = useState<SolaConfig | null>(null);

  // Payment form
  const [cardToken, setCardToken] = useState("");
  const [cvvToken, setCvvToken] = useState("");
  const [cardIssuer, setCardIssuer] = useState("");
  const [cardFieldReady, setCardFieldReady] = useState(false);
  const [cvvFieldReady, setCvvFieldReady] = useState(false);
  const [cardholderName, setCardholderName] = useState("");
  const [zip, setZip] = useState("");

  const cardFieldRef = useRef<any>(null);
  const cvvFieldRef = useRef<any>(null);

  useEffect(() => {
    if (invoiceId) {
      fetchInvoice();
    }
  }, [invoiceId, shul.id]);

  const fetchInvoice = async () => {
    try {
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
        .single();

      if (invoiceError) throw invoiceError;
      if (!invoiceData) {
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

      // Try to get campaign's primary processor
      if (campaignId) {
        const { data: campaignProcessor } = await supabase
          .from('campaign_processors')
          .select('processor_account_id')
          .eq('campaign_id', campaignId)
          .eq('is_primary', true)
          .single();

        if (campaignProcessor) {
          processorAccountId = campaignProcessor.processor_account_id;
        }
      }

      // Fallback to default processor
      if (!processorAccountId) {
        const { data: settings } = await supabase
          .from('settings')
          .select('setting_value')
          .eq('shul_id', shul.id)
          .eq('setting_key', 'default_processor_account_id')
          .single();

        if (settings?.setting_value) {
          processorAccountId = settings.setting_value as string;
        }
      }

      // Last fallback - any active processor
      if (!processorAccountId) {
        const { data: anyProcessor } = await supabase
          .from('processor_accounts')
          .select('id')
          .eq('shul_id', shul.id)
          .eq('is_active', true)
          .limit(1)
          .single();

        if (anyProcessor) {
          processorAccountId = anyProcessor.id;
        }
      }

      if (processorAccountId) {
        setProcessorId(processorAccountId);
        await fetchSolaConfig(processorAccountId);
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

  const account = solaConfig ? {
    xKey: solaConfig.ifieldsKey,
    xSoftwareName: solaConfig.softwareName,
    xSoftwareVersion: solaConfig.softwareVersion,
  } : null;

  const iFieldOptions = {
    enableLogging: false,
    autoFormat: true,
    autoFormatSeparator: " ",
    iFieldstyle: {
      width: "100%",
      height: "44px",
      border: "1px solid hsl(var(--input))",
      borderRadius: "6px",
      padding: "10px 12px",
      fontSize: "16px",
      backgroundColor: "hsl(var(--background))",
      color: "hsl(var(--foreground))",
    },
  };

  const handleCardToken = (data: TokenData) => {
    setCardToken(data.xToken);
  };

  const handleCvvToken = (data: TokenData) => {
    setCvvToken(data.xToken);
  };

  const handleCardUpdate = (data: any) => {
    if (data.issuer) {
      setCardIssuer(data.issuer);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!invoice || !processorId || !solaConfig) {
      toast.error("Payment is not available for this invoice");
      return;
    }

    if (!cardholderName || !zip) {
      toast.error("Please fill in cardholder name and ZIP code");
      return;
    }

    setSubmitting(true);

    try {
      // Get tokens
      if (cardFieldRef.current) {
        cardFieldRef.current.getToken();
      }
      if (cvvFieldRef.current) {
        cvvFieldRef.current.getToken();
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));

      if (!cardToken) {
        toast.error("Unable to process card. Please try again.");
        setSubmitting(false);
        return;
      }

      const paymentAmount = invoice.balance_due || invoice.total_amount || 0;

      // Process payment
      const { data: paymentResult, error: paymentError } = await supabase.functions.invoke(
        "process-cardknox-payment",
        {
          body: {
            invoice_id: invoice.id,
            amount: paymentAmount,
            processor_account_id: processorId,
            payment_token: cardToken,
            cvv_token: cvvToken,
            name: cardholderName,
            zip: zip,
            campaign_id: invoice.items[0]?.campaign_id || null,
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

  if (loading) {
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
                ${(invoice.balance_due || invoice.total_amount || 0).toFixed(2)}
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

  return (
    <div className="py-12">
      <div className="container mx-auto px-4 max-w-2xl">
        <div className="text-center mb-8">
          <FileText className="h-12 w-12 mx-auto mb-4 text-primary" />
          <h1 className="text-3xl font-bold text-primary mb-2">Pay Invoice</h1>
          <p className="text-muted-foreground">Invoice #{invoice.invoice_number}</p>
        </div>

        <Card className="border-0 shadow-lg mb-6">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Invoice Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center pb-4 border-b">
              <span className="text-muted-foreground">Billed To</span>
              <span className="font-medium">
                {invoice.person.first_name} {invoice.person.last_name}
              </span>
            </div>
            
            {invoice.items.map((item) => (
              <div key={item.id} className="flex justify-between items-center">
                <span className="text-muted-foreground">{item.description}</span>
                <span className="font-medium">${(item.total_amount || 0).toFixed(2)}</span>
              </div>
            ))}

            <div className="flex justify-between items-center pt-4 border-t">
              <span className="font-semibold">Amount Due</span>
              <span className="text-2xl font-bold text-primary">
                ${(invoice.balance_due || invoice.total_amount || 0).toFixed(2)}
              </span>
            </div>
          </CardContent>
        </Card>

        {!solaConfig ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Online payment is not available. Please contact the organization.
            </AlertDescription>
          </Alert>
        ) : (
          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <CreditCard className="h-5 w-5" />
                Payment Information
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label>Cardholder Name</Label>
                  <Input
                    value={cardholderName}
                    onChange={(e) => setCardholderName(e.target.value)}
                    placeholder="Name on card"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label>Card Number</Label>
                  {account && (
                    <IField
                      ref={cardFieldRef}
                      type="card"
                      account={account}
                      options={iFieldOptions}
                      onToken={handleCardToken}
                      onUpdate={handleCardUpdate}
                      onLoad={() => setCardFieldReady(true)}
                    />
                  )}
                  {cardIssuer && (
                    <p className="text-xs text-muted-foreground capitalize">{cardIssuer}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>CVV</Label>
                    {account && (
                      <IField
                        ref={cvvFieldRef}
                        type="cvv"
                        account={account}
                        options={iFieldOptions}
                        onToken={handleCvvToken}
                        onLoad={() => setCvvFieldReady(true)}
                      />
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>ZIP Code</Label>
                    <Input
                      value={zip}
                      onChange={(e) => setZip(e.target.value)}
                      placeholder="12345"
                      maxLength={10}
                      required
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full h-12 text-lg"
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
                      Pay ${(invoice.balance_due || invoice.total_amount || 0).toFixed(2)}
                    </>
                  )}
                </Button>

                <p className="text-xs text-center text-muted-foreground">
                  <Lock className="inline h-3 w-3 mr-1" />
                  Secure payment processed by Cardknox
                </p>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
