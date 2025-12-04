import { useState, useRef, useEffect, useCallback, FormEvent, useMemo } from "react";
import IField from "@cardknox/react-ifields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Lock, CreditCard } from "lucide-react";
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

interface SolaConfig {
  ifieldsKey: string;
  softwareName: string;
  softwareVersion: string;
}

const CARD_TYPE = "card";
const CVV_TYPE = "cvv";
const TOKEN_TIMEOUT_MS = 10_000;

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
  const [cardIssuer, setCardIssuer] = useState<string>("");
  const [name, setName] = useState("");
  const [zip, setZip] = useState("");
  const [cardFieldReady, setCardFieldReady] = useState(false);
  const [cvvFieldReady, setCvvFieldReady] = useState(false);
  const [solaConfig, setSolaConfig] = useState<SolaConfig | null>(null);
  const [fetchingConfig, setFetchingConfig] = useState(true);

  const cardFieldRef = useRef<any>(null);
  const cvvFieldRef = useRef<any>(null);

  // Promise resolvers for tokenization
  const cardTokenResolverRef = useRef<((token: string) => void) | null>(null);
  const cvvTokenResolverRef = useRef<((token: string) => void) | null>(null);

  // Load Sola / Cardknox config
  useEffect(() => {
    const fetchSolaConfig = async () => {
      setFetchingConfig(true);
      try {
        const { data, error } = await supabase.functions.invoke("sola-config", {
          body: { processor_account_id: processorAccountId },
        });

        if (error) throw error;
        if (!data || !data.ifieldsKey) {
          throw new Error("Cardknox iFields key not configured");
        }

        console.log("Sola config loaded successfully");
        setSolaConfig(data);
      } catch (error: any) {
        console.error("Error fetching Sola config:", error);
        toast.error("Failed to initialize payment form");
        setSolaConfig(null);
      } finally {
        setFetchingConfig(false);
      }
    };

    if (processorAccountId) {
      fetchSolaConfig();
    }
  }, [processorAccountId]);

  const account = useMemo(
    () =>
      solaConfig
        ? {
            xKey: solaConfig.ifieldsKey,
            xSoftwareName: solaConfig.softwareName,
            xSoftwareVersion: solaConfig.softwareVersion,
          }
        : null,
    [solaConfig],
  );

  const iFieldOptions = useMemo(
    () => ({
      enableLogging: true,
      autoFormat: true,
      autoFormatSeparator: " ",
      placeholder: "",
      iFieldstyle: {
        width: "100%",
        height: "44px",
        border: "none",
        borderRadius: "0",
        padding: "10px 12px",
        fontSize: "14px",
        fontFamily: "inherit",
        backgroundColor: "transparent",
        color: "inherit",
        outline: "none",
      },
    }),
    [],
  );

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

      const timeoutId = setTimeout(() => {
        cardTokenResolverRef.current = null;
        reject(new Error("Card tokenization timed out"));
      }, TOKEN_TIMEOUT_MS);

      cardTokenResolverRef.current = (token: string) => {
        clearTimeout(timeoutId);
        cardTokenResolverRef.current = null;
        resolve(token);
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

      const timeoutId = setTimeout(() => {
        cvvTokenResolverRef.current = null;
        reject(new Error("CVV tokenization timed out"));
      }, TOKEN_TIMEOUT_MS);

      cvvTokenResolverRef.current = (token: string) => {
        clearTimeout(timeoutId);
        cvvTokenResolverRef.current = null;
        resolve(token);
      };

      cvvFieldRef.current.getToken();
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error("Please enter cardholder name");
      return;
    }

    if (!zip.trim()) {
      toast.error("Please enter ZIP code");
      return;
    }

    if (!cardFieldReady || !cvvFieldReady) {
      toast.error("Payment fields are still loading. Please wait a moment.");
      return;
    }

    try {
      setLoading(true);
      console.log("Starting tokenization...");

      const [cardToken, cvvToken] = await Promise.all([getCardToken(), getCvvToken()]);

      console.log("Tokens received, processing payment...");

      if (!cardToken) {
        throw new Error("Failed to tokenize card");
      }

      const { data, error } = await supabase.functions.invoke("process-cardknox-payment", {
        body: {
          invoice_id: invoiceId,
          amount,
          processor_account_id: processorAccountId,
          payment_token: cardToken,
          cvv_token: cvvToken || "",
          name: name.trim(),
          zip: zip.trim(),
          campaign_id: campaignId,
          save_card: saveCard,
        },
      });

      if (error) {
        console.error("Payment processing error:", error);
        throw new Error(error.message || "Payment failed");
      }

      if (!data?.success) {
        throw new Error(data?.error || "Payment failed");
      }

      toast.success(`Payment of $${amount.toFixed(2)} processed successfully!`);
      onSuccess();
    } catch (error: any) {
      console.error("Payment error:", error);
      toast.error(error.message || "Payment processing failed");
    } finally {
      setLoading(false);
    }
  };

  if (fetchingConfig) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <span className="ml-2 text-sm text-muted-foreground">Loading payment form...</span>
      </div>
    );
  }

  if (!solaConfig || !account) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Payment processor is not properly configured. Please contact support.</AlertDescription>
      </Alert>
    );
  }

  const formattedAmount = `$${amount.toFixed(2)}`;

  return (
    <Card className="border-none shadow-none p-0">
      <CardHeader className="px-0 pt-0">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1">
          <CreditCard className="h-3 w-3" />
          <span>Invoice #{invoiceId}</span>
        </div>
        <CardTitle className="text-lg">Pay {formattedAmount}</CardTitle>
        <CardDescription className="flex items-center gap-2 mt-2 text-xs">
          <Lock className="h-3 w-3" />
          <span>Secure payment &mdash; card details are tokenized and never stored.</span>
        </CardDescription>
      </CardHeader>

      <CardContent className="px-0 pb-0 pt-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Cardholder Name *</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="John Doe"
              disabled={loading}
              autoComplete="cc-name"
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Card Number *</Label>
            <div className="border rounded-md bg-background overflow-hidden">
              <IField
                ref={cardFieldRef}
                type={CARD_TYPE}
                account={account}
                options={iFieldOptions}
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

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>CVV *</Label>
              <div className="border rounded-md bg-background overflow-hidden">
                <IField
                  ref={cvvFieldRef}
                  type={CVV_TYPE}
                  account={account}
                  options={iFieldOptions}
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

            <div className="space-y-2">
              <Label htmlFor="zip">ZIP Code *</Label>
              <Input
                id="zip"
                value={zip}
                onChange={(e) => setZip(e.target.value)}
                placeholder="12345"
                maxLength={10}
                disabled={loading}
                autoComplete="billing postal-code"
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !cardFieldReady || !cvvFieldReady}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Pay {formattedAmount}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
