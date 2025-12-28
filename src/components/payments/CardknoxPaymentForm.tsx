import { useState, useRef, useEffect, useCallback } from "react";
import IField from "@cardknox/react-ifields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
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

  // Promise resolvers for token flow
  const cardTokenResolverRef = useRef<((token: string) => void) | null>(null);
  const cvvTokenResolverRef = useRef<((token: string) => void) | null>(null);

  useEffect(() => {
    fetchSolaConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processorAccountId]);

  const fetchSolaConfig = async () => {
    try {
      setFetchingConfig(true);

      const { data, error } = await supabase.functions.invoke("sola-config", {
        body: { processor_account_id: processorAccountId },
      });

      if (error) throw error;
      if (!data || !data.ifieldsKey) throw new Error("Cardknox iFields key not configured");

      setSolaConfig(data);
    } catch (error: any) {
      console.error("Error fetching Sola config:", error);
      toast.error("Failed to initialize payment form");
      setSolaConfig(null);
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
   * Make iFields visually match shadcn Input.
   * IMPORTANT: the wrapper provides border/padding; iFields style should be transparent.
   */
  const options = {
    enableLogging: false,
    autoFormat: true,
    autoFormatSeparator: " ",
    placeholder: "",
    iFieldstyle: {
      width: "100%",
      height: "100%",
      boxSizing: "border-box" as const,
      border: "none",
      borderRadius: "0",
      padding: "0", // wrapper handles padding
      margin: "0",
      fontSize: "14px",
      fontFamily: "inherit",
      backgroundColor: "transparent",
      color: "inherit",
      outline: "none",
      lineHeight: "20px",
    },
  };

  const handleCardToken = useCallback((data: TokenData) => {
    if (cardTokenResolverRef.current && data?.xToken) {
      cardTokenResolverRef.current(data.xToken);
      cardTokenResolverRef.current = null;
    }
  }, []);

  const handleCvvToken = useCallback((data: TokenData) => {
    if (cvvTokenResolverRef.current && data?.xToken) {
      cvvTokenResolverRef.current(data.xToken);
      cvvTokenResolverRef.current = null;
    }
  }, []);

  const handleCardUpdate = useCallback((data: any) => {
    if (data?.issuer) setCardIssuer(data.issuer);
  }, []);

  const getCardToken = (): Promise<string> =>
    new Promise((resolve, reject) => {
      if (!cardFieldRef.current) return reject(new Error("Card field not ready"));

      const timeout = setTimeout(() => {
        cardTokenResolverRef.current = null;
        reject(new Error("Card tokenization timed out"));
      }, 10000);

      cardTokenResolverRef.current = (token: string) => {
        clearTimeout(timeout);
        resolve(token);
      };

      cardFieldRef.current.getToken();
    });

  const getCvvToken = (): Promise<string> =>
    new Promise((resolve, reject) => {
      if (!cvvFieldRef.current) return reject(new Error("CVV field not ready"));

      const timeout = setTimeout(() => {
        cvvTokenResolverRef.current = null;
        reject(new Error("CVV tokenization timed out"));
      }, 10000);

      cvvTokenResolverRef.current = (token: string) => {
        clearTimeout(timeout);
        resolve(token);
      };

      cvvFieldRef.current.getToken();
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) return toast.error("Please enter cardholder name");
    if (!zip.trim()) return toast.error("Please enter ZIP code");

    try {
      setLoading(true);

      const [cardToken, cvvToken] = await Promise.all([getCardToken(), getCvvToken()]);
      if (!cardToken) throw new Error("Failed to tokenize card");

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

      if (error) throw new Error(error.message || "Payment failed");
      if (!data?.success) throw new Error(data?.error || "Payment failed");

      toast.success(`Payment of $${amount.toFixed(2)} processed successfully!`);
      onSuccess();
    } catch (error: any) {
      console.error("Payment error:", error);
      toast.error(error?.message || "Payment processing failed");
    } finally {
      setLoading(false);
    }
  };

  if (fetchingConfig) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin" />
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

  const FieldShell = ({ children, disabled }: { children: React.ReactNode; disabled?: boolean }) => (
    <div
      className={[
        "h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm",
        "shadow-sm transition-colors",
        "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 ring-offset-background",
        disabled ? "opacity-60 pointer-events-none" : "",
      ].join(" ")}
    >
      <div className="h-full w-full">{children}</div>
    </div>
  );

  return (
    <Card className="border-muted/60 shadow-sm">
      <CardHeader className="space-y-1">
        <CardTitle className="text-base">Payment Method</CardTitle>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5" />
          <span>Secure payment — card details are tokenized and never stored</span>
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          <Separator />

          <div className="grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name on card</Label>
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
              <Label>Card number</Label>
              <FieldShell disabled={loading}>
                {account && (
                  <IField
                    ref={cardFieldRef}
                    type={CARD_TYPE}
                    account={account}
                    options={options}
                    onLoad={() => setCardFieldReady(true)}
                    onToken={handleCardToken}
                    onUpdate={handleCardUpdate}
                    onError={(err: any) => console.error("Card iField error:", err)}
                  />
                )}
              </FieldShell>

              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{cardIssuer ? `Card type: ${cardIssuer}` : " "}</span>
                <span className="text-xs text-muted-foreground">Powered by Cardknox</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Security code (CVC)</Label>
                <FieldShell disabled={loading}>
                  {account && (
                    <IField
                      ref={cvvFieldRef}
                      type={CVV_TYPE}
                      account={account}
                      options={options}
                      issuer={cardIssuer}
                      onLoad={() => setCvvFieldReady(true)}
                      onToken={handleCvvToken}
                      onError={(err: any) => console.error("CVV iField error:", err)}
                    />
                  )}
                </FieldShell>
              </div>

              <div className="space-y-2">
                <Label htmlFor="zip">ZIP</Label>
                <Input
                  id="zip"
                  value={zip}
                  onChange={(e) => setZip(e.target.value)}
                  placeholder="12345"
                  maxLength={10}
                  disabled={loading}
                  autoComplete="postal-code"
                  required
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <Button type="submit" className="w-full" disabled={loading || !cardFieldReady || !cvvFieldReady}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Pay ${amount.toFixed(2)}
            </Button>

            <Button type="button" variant="ghost" className="mt-2 w-full" onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
