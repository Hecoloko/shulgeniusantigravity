import { useState, useRef, useEffect, useCallback, forwardRef, useImperativeHandle, useMemo } from "react";
import IField from "@cardknox/react-ifields";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Lock, CreditCard, Calendar, User, Hash, CheckCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface CardknoxPaymentTokenResult {
  cardToken: string;
  cvvToken: string;
  cardholderName: string;
  zip: string;
  exp: string;
}

export interface CardknoxPaymentFormRef {
  getTokens: () => Promise<CardknoxPaymentTokenResult>;
}

interface CardknoxPaymentFormProps {
  processorAccountId: string;
  disabled?: boolean;
  className?: string;
  defaultName?: string;
  defaultZip?: string;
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

/* Premium Field Wrapper */
const FieldWrapper = ({ children, icon: Icon, active = false, disabled = false }: { children: React.ReactNode; icon: any, active?: boolean; disabled?: boolean }) => (
  <div
    className={[
      "relative h-11 w-full rounded-md border bg-background text-sm transition-all duration-200",
      "hover:border-primary/50",
      active ? "ring-2 ring-primary ring-offset-2 border-primary" : "border-input",
      disabled ? "opacity-60 pointer-events-none" : "",
    ].join(" ")}
  >
    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground z-10 pointer-events-none">
      <Icon className="h-4 w-4" />
    </div>
    <div className="h-full w-full relative z-0">
      {children}
    </div>
  </div>
);

export const CardknoxPaymentForm = forwardRef<CardknoxPaymentFormRef, CardknoxPaymentFormProps>(
  ({ processorAccountId, disabled = false, className, defaultName = "", defaultZip = "" }, ref) => {
    const [cardIssuer, setCardIssuer] = useState<string>("");
    const [name, setName] = useState(defaultName);
    const [zip, setZip] = useState(defaultZip);
    const [exp, setExp] = useState("");
    const [cardFieldReady, setCardFieldReady] = useState(false);
    const [cvvFieldReady, setCvvFieldReady] = useState(false);
    const [solaConfig, setSolaConfig] = useState<SolaConfig | null>(null);
    const [fetchingConfig, setFetchingConfig] = useState(true);

    const cardFieldRef = useRef<any>(null);
    const cvvFieldRef = useRef<any>(null);

    // Store token resolvers for promise-based flow
    const cardTokenResolverRef = useRef<((token: string) => void) | null>(null);
    const cvvTokenResolverRef = useRef<((token: string) => void) | null>(null);

    useImperativeHandle(ref, () => ({
      getTokens: async () => {
        console.log("getTokens called - Form State:", { name, zip, exp });
        if (!name.trim()) throw new Error("Please enter a cardholder name.");
        if (!zip.trim()) throw new Error("Please enter a ZIP code.");
        if (!exp.trim()) throw new Error("Please enter an expiration date.");

        // Basic Exp Validation (MM/YY)
        if (!/^\d{2}\/\d{2}$/.test(exp)) throw new Error("Expiration date must be MM/YY.");

        // Tokenize
        console.log("Starting tokenization promises...");
        const [cardToken, cvvToken] = await Promise.all([getCardToken(), getCvvToken()]);
        console.log("Tokenization complete", { cardToken, cvvToken });

        return {
          cardToken,
          cvvToken,
          cardholderName: name,
          zip,
          exp
        };
      }
    }));

    useEffect(() => {
      fetchSolaConfig();

      return () => {
        cardTokenResolverRef.current = null;
        cvvTokenResolverRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [processorAccountId]);

    const fetchSolaConfig = async () => {
      try {
        console.log("Fetching iFields config for account:", processorAccountId);

        // Add timestamp to body to ensure unique request hash (busting any potential caches)
        const { data, error } = await supabase.functions.invoke("sola-config", {
          body: {
            processor_account_id: processorAccountId,
            timestamp: Date.now()
          },
        });

        if (error) throw error;

        if (!data || !data.ifieldsKey) {
          throw new Error("Cardknox iFields key not configured");
        }

        setSolaConfig(data);
      } catch (error: any) {
        console.error("Error fetching Sola config:", error);
        toast.error("Failed to initialize payment form");
      } finally {
        setFetchingConfig(false);
      }
    };

    const account = useMemo(() => (solaConfig
      ? {
        xKey: solaConfig.ifieldsKey,
        xSoftwareName: "ShulGenius",
        xSoftwareVersion: "1.0",
      }
      : {
        xKey: "",
        xSoftwareName: "",
        xSoftwareVersion: "",
      }), [solaConfig]);

    const isLocalhost = typeof window !== 'undefined' && window.location.hostname === 'localhost';

    const options = useMemo(() => ({
      enableLogging: true,
      autoFormat: true,
      autoFormatSeparator: " ",
      enableAutoFill: !isLocalhost, // Allow browser autofill (fix copy-paste issues), disable on localhost to avoid warnings
      placeholder: "",
      iFieldstyle: {
        width: "100%",
        height: "100%",
        maxHeight: "100%",
        boxSizing: "border-box" as const,
        border: "none",
        borderRadius: "0",
        padding: "12px 12px 12px 42px", // Increased left padding for icon, added vertical padding
        fontSize: "14px",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        backgroundColor: "transparent",
        color: "inherit",
        outline: "none",
        overflow: "hidden",
        resize: "none",
        whiteSpace: "nowrap",
        lineHeight: "20px",
      },
    }), [isLocalhost]);

    const handleCardToken = useCallback((data: TokenData) => {
      console.log("Card Token received:", data);
      if (cardTokenResolverRef.current && data.xToken) {
        cardTokenResolverRef.current(data.xToken);
        cardTokenResolverRef.current = null;
      }
    }, []);

    const handleCvvToken = useCallback((data: TokenData) => {
      console.log("CVV Token received:", data);
      if (cvvTokenResolverRef.current && data.xToken) {
        cvvTokenResolverRef.current(data.xToken);
        cvvTokenResolverRef.current = null;
      }
    }, []);

    const handleCardLoad = useCallback(() => {
      console.log("Card Field Loaded");
      setCardFieldReady(true);
    }, []);

    const handleCvvLoad = useCallback(() => {
      console.log("CVV Field Loaded");
      setCvvFieldReady(true);
    }, []);

    const handleError = useCallback((error: any) => {
      console.error("iField error:", error);
    }, []);

    const handleCardUpdate = useCallback((data: any) => {
      if (data.issuer) {
        setCardIssuer(data.issuer);
      }
    }, []);

    const getCardToken = (): Promise<string> => {
      return new Promise((resolve, reject) => {
        console.log("getCardToken initiating...");
        if (!cardFieldRef.current) {
          console.error("Card field ref missing");
          reject(new Error("Card field not ready"));
          return;
        }

        cardTokenResolverRef.current = resolve;

        const timeout = setTimeout(() => {
          console.error("Card tokenization timed out");
          cardTokenResolverRef.current = null;
          reject(new Error("Card tokenization timed out"));
        }, 30000);

        const originalResolver = cardTokenResolverRef.current;
        cardTokenResolverRef.current = (token: string) => {
          clearTimeout(timeout);
          if (originalResolver) originalResolver(token);
        };

        console.log("Calling cardFieldRef.current.getToken()");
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
        }, 30000);

        const originalResolver = cvvTokenResolverRef.current;
        cvvTokenResolverRef.current = (token: string) => {
          clearTimeout(timeout);
          if (originalResolver) originalResolver(token);
        };

        cvvFieldRef.current.getToken();
      });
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
          <AlertDescription>Payment processor not configured.</AlertDescription>
        </Alert>
      );
    }

    return (
      <div className={`space-y-5 ${className}`}>
        {/* Card Number */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-muted-foreground">Card Number</Label>
          <FieldWrapper icon={CreditCard} disabled={disabled}>
            {account && (
              <IField
                ref={cardFieldRef}
                type={CARD_TYPE}
                account={account}
                options={options}
                onLoad={handleCardLoad}
                onToken={handleCardToken}
                onUpdate={handleCardUpdate}
                onError={handleError}
              />
            )}
          </FieldWrapper>
          {cardIssuer && (
            <div className="flex items-center gap-1.5 mt-1 ml-1 text-xs text-muted-foreground animate-in fade-in slide-in-from-left-2">
              <CheckCircle className="h-3 w-3 text-green-500" />
              <span className="capitalize">{cardIssuer}</span>
            </div>
          )}
        </div>

        {/* Expiry, CVV, Zip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Expiry */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-muted-foreground">Exp. Date</Label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={exp}
                onChange={(e) => {
                  let v = e.target.value.replace(/\D/g, "");
                  if (v.length >= 2) {
                    v = v.slice(0, 2) + "/" + v.slice(2, 4);
                  }
                  setExp(v);
                }}
                placeholder="MM/YY"
                className="h-11 pl-10 transition-all hover:border-primary/50 focus:border-primary"
                disabled={disabled}
                maxLength={5}
                required
              />
            </div>
          </div>

          {/* CVV */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-muted-foreground">CVV</Label>
            <FieldWrapper icon={Lock} disabled={disabled}>
              {account && (
                <IField
                  ref={cvvFieldRef}
                  type={CVV_TYPE}
                  account={account}
                  options={options}
                  issuer={cardIssuer}
                  onLoad={handleCvvLoad}
                  onToken={handleCvvToken}
                  onError={handleError}
                />
              )}
            </FieldWrapper>
          </div>

          {/* Zip */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-muted-foreground">ZIP Code</Label>
            <div className="relative">
              <Hash className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={zip}
                onChange={(e) => setZip(e.target.value)}
                placeholder="12345"
                className="h-11 pl-10 transition-all hover:border-primary/50 focus:border-primary"
                disabled={disabled}
                maxLength={10}
                required
              />
            </div>
          </div>
        </div>

        {/* Name on Card */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-muted-foreground">Cardholder Name</Label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name on card"
              className="h-11 pl-10 transition-all hover:border-primary/50 focus:border-primary"
              disabled={disabled}
              required
            />
          </div>
        </div>

        <div className="flex justify-center pt-2">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/30 px-3 py-1 rounded-full">
            <Lock className="h-3 w-3" />
            <span>Secure payment processing powered by Cardknox</span>
          </div>
        </div>
      </div>
    );
  }
);

CardknoxPaymentForm.displayName = "CardknoxPaymentForm";
