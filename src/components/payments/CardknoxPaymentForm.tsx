import { useState, useRef, useEffect } from "react";
import IField from "@cardknox/react-ifields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, CreditCard, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface CardknoxPaymentFormProps {
  invoiceId: string;
  amount: number;
  processorAccountId: string;
  onSuccess: () => void;
  onCancel: () => void;
  campaignId?: string;
  saveCard?: boolean;
}

interface TokenData {
  xToken: string;
  xTokenType: string;
}

export function CardknoxPaymentForm({
  invoiceId,
  amount,
  processorAccountId,
  onSuccess,
  onCancel,
  campaignId,
  saveCard = false,
}: CardknoxPaymentFormProps) {
  const [loading, setLoading] = useState(false);
  const [cardToken, setCardToken] = useState<string>("");
  const [cvvToken, setCvvToken] = useState<string>("");
  const [cardIssuer, setCardIssuer] = useState<string>("");
  const [name, setName] = useState("");
  const [zip, setZip] = useState("");
  const [cardFieldReady, setCardFieldReady] = useState(false);
  const [cvvFieldReady, setCvvFieldReady] = useState(false);
  const [xKey, setXKey] = useState<string>("");
  const [fetchingKey, setFetchingKey] = useState(true);

  const cardFieldRef = useRef<any>(null);
  const cvvFieldRef = useRef<any>(null);

  useEffect(() => {
    fetchProcessorKey();
  }, [processorAccountId]);

  const fetchProcessorKey = async () => {
    try {
      const { data, error } = await supabase
        .rpc('decrypt_processor_credentials', {
          p_processor_account_id: processorAccountId
        });

      if (error) throw error;
      
      // Type assertion for the credentials object
      const credentials = data as any;
      if (!credentials || !credentials.xIFieldsKey) {
        throw new Error('Cardknox iFields key not configured');
      }

      setXKey(credentials.xIFieldsKey); // Use iFields key for frontend tokenization
    } catch (error: any) {
      console.error('Error fetching processor key:', error);
      toast.error('Failed to initialize payment form');
    } finally {
      setFetchingKey(false);
    }
  };

  // Account configuration
  const account = {
    xKey: xKey,
    xSoftwareName: "ShulGenius",
    xSoftwareVersion: "1.0",
  };

  const options = {
    enableLogging: true,
    autoFormat: true,
    autoFormatSeparator: " ",
    iFieldstyle: {
      width: "100%",
      height: "40px",
      border: "1px solid hsl(var(--input))",
      borderRadius: "6px",
      padding: "8px 12px",
      fontSize: "14px",
      backgroundColor: "hsl(var(--background))",
      color: "hsl(var(--foreground))",
    },
  };

  // Type constants
  const CARD_TYPE = "card";
  const CVV_TYPE = "cvv";

  const handleCardToken = (data: TokenData) => {
    console.log("Card token received:", data);
    setCardToken(data.xToken);
  };

  const handleCvvToken = (data: TokenData) => {
    console.log("CVV token received:", data);
    setCvvToken(data.xToken);
  };

  const handleCardUpdate = (data: any) => {
    if (data.issuer) {
      setCardIssuer(data.issuer);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name || !zip) {
      toast.error("Please fill in all fields");
      return;
    }

    try {
      setLoading(true);

      // Get tokens from iFields
      if (cardFieldRef.current) {
        cardFieldRef.current.getToken();
      }
      if (cvvFieldRef.current) {
        cvvFieldRef.current.getToken();
      }

      // Wait a moment for tokens to be received
      await new Promise((resolve) => setTimeout(resolve, 1000));

      if (!cardToken) {
        toast.error("Unable to tokenize card. Please try again.");
        setLoading(false);
        return;
      }

      console.log('Processing Cardknox payment with tokens...');

      // Process payment via edge function
      const { data, error } = await supabase.functions.invoke(
        "process-cardknox-payment",
        {
          body: {
            invoice_id: invoiceId,
            amount: amount,
            processor_account_id: processorAccountId,
            payment_token: cardToken,
            cvv_token: cvvToken,
            name: name,
            zip: zip,
            campaign_id: campaignId,
            save_card: saveCard,
          },
        }
      );

      if (error) {
        console.error('Payment processing error:', error);
        throw new Error(error.message || 'Payment failed');
      }

      if (!data?.success) {
        throw new Error(data?.error || "Payment failed");
      }

      console.log('Payment successful:', data);
      toast.success(`Payment of $${amount.toFixed(2)} processed successfully!`);
      onSuccess();
    } catch (error: any) {
      console.error("Payment error:", error);
      toast.error(error.message || "Payment processing failed");
    } finally {
      setLoading(false);
    }
  };

  if (fetchingKey) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  if (!xKey) {
    return (
      <Card>
        <CardContent className="py-8">
          <Alert>
            <AlertDescription>
              Payment processor not properly configured. Please contact support.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="h-5 w-5" />
          Secure Payment
        </CardTitle>
        <CardDescription>Amount due: ${amount.toFixed(2)}</CardDescription>
      </CardHeader>
      <CardContent>
        <Alert className="mb-4">
          <Lock className="h-4 w-4" />
          <AlertDescription>
            Your payment information is encrypted and secure. Card details are tokenized
            and never stored on our servers.
          </AlertDescription>
        </Alert>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Cardholder Name *</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="John Doe"
              disabled={loading}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Card Number *</Label>
            <IField
              ref={cardFieldRef}
              type={CARD_TYPE}
              account={account}
              options={options}
              onLoad={() => {
                console.log('Card iField loaded');
                setCardFieldReady(true);
              }}
              onToken={handleCardToken}
              onUpdate={handleCardUpdate}
              onError={(error) => {
                console.error("Card iField error:", error);
                toast.error("Card field error");
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>CVV *</Label>
              <IField
                ref={cvvFieldRef}
                type={CVV_TYPE}
                account={account}
                options={options}
                issuer={cardIssuer}
                onLoad={() => {
                  console.log('CVV iField loaded');
                  setCvvFieldReady(true);
                }}
                onToken={handleCvvToken}
                onError={(error) => {
                  console.error("CVV iField error:", error);
                  toast.error("CVV field error");
                }}
              />
            </div>

            <div className="space-y-2">
              <Label>ZIP Code *</Label>
              <Input
                value={zip}
                onChange={(e) => setZip(e.target.value)}
                placeholder="12345"
                maxLength={10}
                disabled={loading}
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || !cardFieldReady || !cvvFieldReady}
              className="bg-gradient-primary"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Pay ${amount.toFixed(2)}
            </Button>
          </div>
        </form>

        <p className="text-xs text-muted-foreground mt-4 text-center">
          🔒 PCI-compliant tokenization via Cardknox iFields. Your card data is never exposed.
        </p>
      </CardContent>
    </Card>
  );
}
