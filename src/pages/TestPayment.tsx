import { useState, useEffect, useRef, useCallback } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, CheckCircle2, XCircle, CreditCard, AlertTriangle, Lock } from "lucide-react";
import { toast } from "sonner";
import IField from "@cardknox/react-ifields";
interface ProcessorAccount {
  id: string;
  account_name: string;
  is_active: boolean;
  processor: {
    name: string;
    processor_type: string;
  };
}

interface SolaConfig {
  ifieldsKey: string;
  softwareName: string;
  softwareVersion: string;
}

const CARD_TYPE = "card";
const CVV_TYPE = "cvv";

export default function TestPayment() {
  // Security: Only allow test payment page in development mode
  if (import.meta.env.MODE !== 'development') {
    return <Navigate to="/dashboard" replace />;
  }

  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [processors, setProcessors] = useState<ProcessorAccount[]>([]);
  const [selectedProcessor, setSelectedProcessor] = useState("");
  const [amount, setAmount] = useState("0.01");
  const [cardholderName, setCardholderName] = useState("Test User");
  const [billingZip, setBillingZip] = useState("12345");
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    details?: any;
  } | null>(null);
  const [solaConfig, setSolaConfig] = useState<SolaConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [cardFieldReady, setCardFieldReady] = useState(false);
  const [cvvFieldReady, setCvvFieldReady] = useState(false);
  const [cardIssuer, setCardIssuer] = useState("");

  const cardFieldRef = useRef<any>(null);
  const cvvFieldRef = useRef<any>(null);
  const cardTokenResolverRef = useRef<((token: string) => void) | null>(null);
  const cvvTokenResolverRef = useRef<((token: string) => void) | null>(null);

  useEffect(() => {
    fetchProcessors();
  }, []);

  useEffect(() => {
    if (selectedProcessor) {
      fetchIFieldsConfig();
    }
  }, [selectedProcessor]);

  const fetchProcessors = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Please log in to access this page");
        return;
      }

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) {
        toast.error("No shul associated with user");
        return;
      }

      const { data, error } = await supabase
        .from('processor_accounts')
        .select(`
          id,
          account_name,
          is_active,
          processor:payment_processors(name, processor_type)
        `)
        .eq('shul_id', userData.shul_id)
        .eq('is_active', true);

      if (error) throw error;

      const cardknoxProcessors = (data || []).filter(
        (p: any) => p.processor?.processor_type === 'cardknox'
      );
      setProcessors(cardknoxProcessors as ProcessorAccount[]);
      
      if (cardknoxProcessors.length > 0) {
        setSelectedProcessor(cardknoxProcessors[0].id);
      }
    } catch (error: any) {
      console.error('Error fetching processors:', error);
      toast.error('Failed to load payment processors');
    } finally {
      setLoading(false);
    }
  };

  const fetchIFieldsConfig = async () => {
    if (!selectedProcessor) return;
    
    setConfigLoading(true);
    setSolaConfig(null);
    setCardFieldReady(false);
    setCvvFieldReady(false);
    
    try {
      const { data, error } = await supabase.functions.invoke('sola-config', {
        body: { processor_account_id: selectedProcessor }
      });

      if (error) throw error;
      
      if (!data?.ifieldsKey) {
        throw new Error("iFields key not configured for this processor");
      }
      
      setSolaConfig(data);
    } catch (error: any) {
      console.error('Error fetching iFields config:', error);
      toast.error(`Failed to load payment config: ${error.message}`);
    } finally {
      setConfigLoading(false);
    }
  };

  const account = solaConfig ? {
    xKey: solaConfig.ifieldsKey,
    xSoftwareName: solaConfig.softwareName,
    xSoftwareVersion: solaConfig.softwareVersion,
  } : null;

  const options = {
    enableLogging: true,
    autoFormat: true,
    autoFormatSeparator: " ",
    placeholder: "",
    iFieldstyle: {
      width: "100%",
      height: "44px",
      boxSizing: "border-box" as const,
      border: "none",
      borderRadius: "0",
      padding: "10px 12px",
      fontSize: "14px",
      fontFamily: "inherit",
      backgroundColor: "transparent",
      color: "inherit",
      outline: "none",
      overflow: "hidden",
      resize: "none",
      whiteSpace: "nowrap",
    },
  };

  const handleCardToken = useCallback((data: any) => {
    console.log("Card token received:", data.xToken ? "yes" : "no");
    if (cardTokenResolverRef.current && data.xToken) {
      cardTokenResolverRef.current(data.xToken);
      cardTokenResolverRef.current = null;
    }
  }, []);

  const handleCvvToken = useCallback((data: any) => {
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

  const handleTestPayment = async () => {
    if (!selectedProcessor) {
      toast.error("Please select a payment processor");
      return;
    }

    if (!cardFieldReady || !cvvFieldReady) {
      toast.error("Please wait for the card form to load");
      return;
    }

    if (!cardholderName.trim()) {
      toast.error("Please enter cardholder name");
      return;
    }

    const testAmount = parseFloat(amount);
    if (isNaN(testAmount) || testAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    setProcessing(true);
    setTestResult(null);

    try {
      // Get tokens
      console.log("Starting tokenization...");
      const [cardToken, cvvToken] = await Promise.all([getCardToken(), getCvvToken()]);
      console.log("Tokens received:", { cardToken: cardToken ? "yes" : "no", cvvToken: cvvToken ? "yes" : "no" });

      // Get user info
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) throw new Error("No shul found");

      // Get or create a test person
      let testPersonId: string;
      const { data: existingPerson } = await supabase
        .from('people')
        .select('id')
        .eq('shul_id', userData.shul_id)
        .eq('email', 'test@testpayment.local')
        .single();

      if (existingPerson) {
        testPersonId = existingPerson.id;
      } else {
        const { data: newPerson, error: personError } = await supabase
          .from('people')
          .insert({
            shul_id: userData.shul_id,
            first_name: 'Test',
            last_name: 'Payment',
            email: 'test@testpayment.local'
          })
          .select()
          .single();

        if (personError) throw personError;
        testPersonId = newPerson.id;
      }

      // Create a test invoice
      const invoiceNumber = `TEST-${Date.now()}`;
      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .insert({
          shul_id: userData.shul_id,
          person_id: testPersonId,
          invoice_number: invoiceNumber,
          total_amount: testAmount,
          balance_due: testAmount,
          status: 'sent'
        })
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice item
      await supabase
        .from('invoice_items')
        .insert({
          invoice_id: invoice.id,
          description: 'Test Payment',
          unit_price: testAmount,
          total_amount: testAmount
        });

      // Process payment
      console.log("Calling process-cardknox-payment...");
      const { data: paymentResult, error: paymentError } = await supabase.functions.invoke('process-cardknox-payment', {
        body: {
          invoice_id: invoice.id,
          amount: testAmount,
          payment_token: cardToken,
          cvv_token: cvvToken,
          name: cardholderName.trim(),
          zip: billingZip.trim(),
          processor_account_id: selectedProcessor
        }
      });

      if (paymentError) {
        throw paymentError;
      }

      if (paymentResult?.error) {
        throw new Error(paymentResult.error);
      }

      setTestResult({
        success: true,
        message: `Payment processed successfully! Transaction ID: ${paymentResult.transactionId}`,
        details: paymentResult
      });

      toast.success("Test payment successful!");

      // Clean up - delete the test invoice
      await supabase.from('invoice_items').delete().eq('invoice_id', invoice.id);
      await supabase.from('invoices').delete().eq('id', invoice.id);

    } catch (error: any) {
      console.error('Test payment error:', error);
      setTestResult({
        success: false,
        message: error.message || 'Payment failed',
        details: error
      });
      toast.error(`Test payment failed: ${error.message}`);
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-6 w-6" />
            Test Payment Processing
          </CardTitle>
          <CardDescription>
            Verify your Cardknox integration is working correctly with a small test transaction
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <Alert className="border-amber-500/50 bg-amber-500/10">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              This will process a <strong>real</strong> transaction. Use a small amount like $0.01 for testing.
              The test invoice will be automatically cleaned up after payment.
            </AlertDescription>
          </Alert>

          {processors.length === 0 ? (
            <Alert variant="destructive">
              <AlertDescription>
                No active Cardknox processors found. Please configure a payment processor in Settings → Financial first.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="space-y-2">
                <Label>Payment Processor</Label>
                <Select value={selectedProcessor} onValueChange={setSelectedProcessor}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select processor" />
                  </SelectTrigger>
                  <SelectContent>
                    {processors.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.account_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Test Amount ($)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.01"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Cardholder Name</Label>
                  <Input
                    value={cardholderName}
                    onChange={(e) => setCardholderName(e.target.value)}
                    placeholder="Test User"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Billing Zip</Label>
                  <Input
                    value={billingZip}
                    onChange={(e) => setBillingZip(e.target.value)}
                    placeholder="12345"
                  />
                </div>
              </div>

              {configLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="ml-2">Loading payment form...</span>
                </div>
              ) : solaConfig && account ? (
                <div className="border rounded-lg p-4 bg-muted/30 space-y-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Lock className="h-4 w-4" />
                    <span>Secure payment - card details are tokenized</span>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Card Number</Label>
                    <div className="border rounded-md bg-background overflow-hidden">
                      <IField
                        ref={cardFieldRef}
                        type={CARD_TYPE}
                        account={account}
                        options={options}
                        onLoad={() => {
                          console.log("Card field loaded");
                          setCardFieldReady(true);
                        }}
                        onToken={handleCardToken}
                        onUpdate={handleCardUpdate}
                        onError={(error: any) => {
                          console.error("Card iField error:", error);
                        }}
                      />
                    </div>
                    {cardIssuer && <p className="text-xs text-muted-foreground">Card type: {cardIssuer}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label>CVV</Label>
                    <div className="border rounded-md bg-background overflow-hidden w-32">
                      <IField
                        ref={cvvFieldRef}
                        type={CVV_TYPE}
                        account={account}
                        options={options}
                        issuer={cardIssuer}
                        onLoad={() => {
                          console.log("CVV field loaded");
                          setCvvFieldReady(true);
                        }}
                        onToken={handleCvvToken}
                        onError={(error: any) => {
                          console.error("CVV iField error:", error);
                        }}
                      />
                    </div>
                  </div>

                  {cardFieldReady && cvvFieldReady && (
                    <p className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      Card form ready
                    </p>
                  )}
                </div>
              ) : (
                <Alert variant="destructive">
                  <AlertDescription>
                    Failed to load payment form. Check that your processor credentials are configured correctly.
                  </AlertDescription>
                </Alert>
              )}

              <Button
                onClick={handleTestPayment}
                disabled={processing || !cardFieldReady || !cvvFieldReady || !selectedProcessor}
                className="w-full"
              >
                {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Process Test Payment (${amount})
              </Button>

              {testResult && (
                <Alert variant={testResult.success ? "default" : "destructive"} className={testResult.success ? "border-green-500/50 bg-green-500/10" : ""}>
                  {testResult.success ? (
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  <AlertDescription>
                    <p className="font-medium">{testResult.message}</p>
                    {testResult.details && (
                      <pre className="mt-2 text-xs bg-muted p-2 rounded overflow-auto max-h-40">
                        {JSON.stringify(testResult.details, null, 2)}
                      </pre>
                    )}
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 text-center">
        <Button variant="link" onClick={() => window.history.back()}>
          ← Back to previous page
        </Button>
      </div>
    </div>
  );
}
