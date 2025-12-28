import { useState, useRef, useEffect, useCallback } from "react";
import IField from "@cardknox/react-ifields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Lock } from "lucide-react";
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

  // Store token resolvers for promise-based flow
  const cardTokenResolverRef = useRef<((token: string) => void) | null>(null);
  const cvvTokenResolverRef = useRef<((token: string) => void) | null>(null);

  useEffect(() => {
    fetchSolaConfig();

    // defensive cleanup so nothing tries to resolve after unmount
    return () => {
      cardTokenResolverRef.current = null;
      cvvTokenResolverRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processorAccountId]);

  const fetchSolaConfig = async () => {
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
    } finally {
      setFetchingConfig(false);
    }
  };

  const account = solaConfig
    ? {
        xKey: solaConfig.ifieldsKey,
        xSoftwareName: solaConfig.softwareName,
        xSoftwareVersion: solaConfig.softwareVersion,
      }
    : null;

  /**
   * IMPORTANT:
   * The wrapper provides border/padding (shadcn-style).
   * iFieldstyle stays transparent and fills the wrapper.
   */
  const options = {
    enableLogging: true,
    autoFormat: true,
    autoFormatSeparator: " ",
    placeholder: "",
    iFieldstyle: {
      width: "100%",
      height: "100%",
      maxHeight: "100%",
      boxSizing: "border-box" as const,
      border: "none",
      borderRadius: "0",
      padding: "0",
      fontSize: "14px",
      fontFamily: "inherit",
      backgroundColor: "transparent",
      color: "inherit",
      outline: "none",
      overflow: "hidden",
      resize: "none",
      whiteSpace: "nowrap",
      lineHeight: "20px",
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

      // Set timeout for token retrieval
      const timeout = setTimeout(() => {
        cardTokenResolverRef.current = null;
        reject(new Error("Card tokenization timed out"));
      }, 10000);

      // Override resolver to clear timeout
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

    if (!name.trim()) {
      toast.error("Please enter cardholder name");
      return;
    }

    if (!zip.trim()) {
      toast.error("Please enter ZIP code");
      return;
    }

    try {
      setLoading(true);

      console.log("Starting tokenization...");

      // Get tokens using promise-based approach
      const [cardToken, cvvToken] = await Promise.all([getCardToken(), getCvvToken()]);

      console.log("Tokens received, processing payment...");

      if (!cardToken) {
        throw new Error("Failed to tokenize card");
      }

      const { data, error } = await supabase.functions.invoke("process-cardknox-payment", {
        body: {
          invoice_id: invoiceId,
          amount: amount,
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

  if (!solaConfig) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Payment processor not properly configured. Please contact support.</AlertDescription>
      </Alert>
    );
  }

  // Shadcn-like shell that makes iFields match Input
  const FieldShell = ({ children, disabled }: { children: React.ReactNode; disabled?: boolean }) => (
    <div
      className={[
        "h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors",
        "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 ring-offset-background",
        disabled ? "opacity-60 pointer-events-none" : "",
      ].join(" ")}
    >
      <div className="h-full w-full">{children}</div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Lock className="h-4 w-4" />
        <span>Secure payment - card details are tokenized and never stored</span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="name">Cardholder Name *</Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="John Doe"
            disabled={loading}
            required
            autoComplete="cc-name"
          />
        </div>

        <div className="space-y-2">
          <Label>Card Number *</Label>

          <FieldShell disabled={loading}>
            {account && (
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
            )}
          </FieldShell>

          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">{cardIssuer ? `Card type: ${cardIssuer}` : " "}</span>
            <span className="text-xs text-muted-foreground">Secure payment processed by Cardknox</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>CVV *</Label>
            <FieldShell disabled={loading}>
              {account && (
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
              )}
            </FieldShell>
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
              required
              autoComplete="postal-code"
            />
          </div>
        </div>

        <div className="pt-2 space-y-2">
          <Button type="submit" className="w-full" disabled={loading || !cardFieldReady || !cvvFieldReady}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Pay ${amount.toFixed(2)}
          </Button>

          <Button type="button" variant="outline" className="w-full" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
