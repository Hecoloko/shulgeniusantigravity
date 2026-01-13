import { useState, useRef, useEffect, useCallback } from "react";
import IField from "@cardknox/react-ifields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Lock, CreditCard } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";

interface AddPaymentMethodDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    shulId: string;
    processorAccountId: string;
    personId: string;
    onSuccess: () => void;
}

interface SolaConfig {
    ifieldsKey: string;
    softwareName: string;
    softwareVersion: string;
}

const CARD_TYPE = "card";

export function AddPaymentMethodDialog({
    open,
    onOpenChange,
    shulId,
    processorAccountId,
    personId,
    onSuccess,
}: AddPaymentMethodDialogProps) {
    const [loading, setLoading] = useState(false);
    const [label, setLabel] = useState("");
    const [isDefault, setIsDefault] = useState(false);
    const [zip, setZip] = useState("");
    const [exp, setExp] = useState("");

    // iFields State
    const [cardIssuer, setCardIssuer] = useState<string>("");
    const [cardFieldReady, setCardFieldReady] = useState(false);
    const [solaConfig, setSolaConfig] = useState<SolaConfig | null>(null);

    const cardFieldRef = useRef<any>(null);
    const cardTokenResolverRef = useRef<((token: string) => void) | null>(null);

    useEffect(() => {
        if (open) {
            if (!solaConfig) fetchSolaConfig();
            // Reset form
            setLabel("");
            setZip("");
            setIsDefault(false);
        }

        return () => {
            cardTokenResolverRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, processorAccountId]);

    const fetchSolaConfig = async () => {
        try {
            // Reusing existing sola-config function if available, 
            // or calling a new simplified one if needed. 
            // Assuming sola-config exists as per CardknoxPaymentForm usage.
            const { data, error } = await supabase.functions.invoke("sola-config", {
                body: { processor_account_id: processorAccountId },
            });

            if (error) throw error;
            if (!data?.ifieldsKey) throw new Error("Missing iFields key");

            setSolaConfig(data);
        } catch (error: any) {
            console.error("Config Error:", error);

            let message = "Failed to load payment configuration";
            if (error.context && typeof error.context.json === 'function') {
                try {
                    const body = await error.context.json();
                    console.error("Error Body:", body);
                    if (body.error) message = body.error;
                } catch (e) { /* ignore */ }
            } else if (error.message) {
                message = error.message;
            }

            toast.error(message);
            onOpenChange(false);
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
        placeholder: "Card Number",
        iFieldstyle: {
            width: "100%",
            height: "100%",
            boxSizing: "border-box" as const,
            border: "none",
            padding: "0",
            fontSize: "14px",
            fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            backgroundColor: "transparent",
            color: "#0f172a", // Explicit text color (slate-900) to ensure contrast
            outline: "none",
        },
    };

    const [maskedCard, setMaskedCard] = useState("");

    // Moved up to ensure availability
    const handleCardUpdate = useCallback((data: any) => {
        // Handle issuer updates from iFields
        if (data.issuer) setCardIssuer(data.issuer);
    }, []);

    const handleCardToken = useCallback((data: { xToken: string, xMaskedCardNumber?: string }) => {
        if (data.xMaskedCardNumber) setMaskedCard(data.xMaskedCardNumber);
        if (cardTokenResolverRef.current && data.xToken) {
            cardTokenResolverRef.current(data.xToken);
            cardTokenResolverRef.current = null;
        }
    }, []);

    const getCardToken = (): Promise<string> => {
        return new Promise((resolve, reject) => {
            if (!cardFieldRef.current) return reject(new Error("Card field not ready"));

            cardTokenResolverRef.current = resolve;
            const timeout = setTimeout(() => {
                cardTokenResolverRef.current = null;
                reject(new Error("Tokenization timed out"));
            }, 10000);

            const originalResolver = cardTokenResolverRef.current;
            cardTokenResolverRef.current = (token: string) => {
                clearTimeout(timeout);
                if (originalResolver) originalResolver(token);
            };

            cardFieldRef.current.getToken();
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!zip.trim()) return toast.error("Please enter ZIP code");
        if (!exp.trim()) return toast.error("Please enter expiration date");

        setLoading(true);
        try {
            const token = await getCardToken();
            if (!token) throw new Error("Failed to tokenize card");

            const { data: { session } } = await supabase.auth.getSession();

            // Call sola-methods
            const effectiveLast4 = maskedCard ? maskedCard.slice(-4) : token.slice(-4);
            const { data, error } = await supabase.functions.invoke("sola-methods", {
                body: {
                    action: 'add_payment_method',
                    shul_id: shulId,
                    person_id: personId,
                    processor_account_id: processorAccountId,
                    token: token,
                    exp: exp.replace(/\D/g, ""),
                    token_type: 'cc',
                    label: label || `${cardIssuer} *${effectiveLast4}`,
                    brand: cardIssuer,
                    last4: effectiveLast4,
                    is_default: isDefault,
                    zip: zip,
                    user_token: session?.access_token // Explicitly pass token
                }
            });

            if (error) throw error;
            if (data?.error) throw new Error(data.error);

            toast.success("Card saved successfully!");
            onSuccess();
            onOpenChange(false);
        } catch (err: any) {
            console.error("Submission Error:", err);
            if ('context' in err && typeof (err as any).context.json === 'function') {
                (err as any).context.json().then((j: any) => console.error("Submission Error Body:", JSON.stringify(j, null, 2)));
            }
            toast.error(err.message || "Error adding card");
        } finally {
            setLoading(false);
        }
    };

    // iFields Wrapper
    const FieldShell = ({ children, disabled }: { children: React.ReactNode; disabled?: boolean }) => (
        <div className={`h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ${disabled ? "opacity-50" : ""}`}>
            <div className="h-full w-full">{children}</div>
        </div>
    );

    // Helper for icons based on issuer
    const CardIcon = ({ issuer }: { issuer: string }) => {
        // You could map 'visa', 'mastercard', 'amex', 'discover' to specific icons here
        // For now, returning a generic CreditCard with a specific color hint if detected
        return <CreditCard className={`h-5 w-5 ${issuer ? 'text-primary' : 'text-muted-foreground'}`} />;
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Add New Card</DialogTitle>
                    <DialogDescription>
                        Securely save a credit card for future payments.
                    </DialogDescription>
                </DialogHeader>

                {/* Preload Inter font for the iFields iframes if not already globally available */}
                <style>{`
                    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap');
                `}</style>

                <form onSubmit={handleSubmit} className="space-y-6 pt-4">

                    {!solaConfig ? (
                        <div className="flex justify-center p-8">
                            <Loader2 className="animate-spin h-8 w-8 text-primary" />
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {/* Nickname Input */}
                            <div className="grid gap-2">
                                <Label htmlFor="nickname">Card Nickname (Optional)</Label>
                                <Input
                                    id="nickname"
                                    placeholder="e.g. Corporate Visa"
                                    value={label}
                                    onChange={e => setLabel(e.target.value)}
                                    disabled={loading}
                                    className="bg-muted/30"
                                />
                            </div>

                            {/* Unified Card Element Container */}
                            <div className="rounded-lg border border-input shadow-sm overflow-hidden bg-background">
                                {/* Row 1: Card Number */}
                                <div className="relative border-b border-input p-3 transition-colors focus-within:bg-muted/20">
                                    <Label className="text-xs font-medium text-muted-foreground block mb-1">Card Number</Label>
                                    <div className="h-10 w-full pr-8">
                                        <IField
                                            className="w-full h-full"
                                            ref={cardFieldRef}
                                            type={CARD_TYPE}
                                            account={account}
                                            options={{ ...options, placeholder: "0000 0000 0000 0000" }}
                                            onLoad={() => setCardFieldReady(true)}
                                            onToken={handleCardToken}
                                            onUpdate={handleCardUpdate}
                                            issuer={cardIssuer}
                                        />
                                    </div>
                                    <div className="absolute top-5 right-3">
                                        <CardIcon issuer={cardIssuer} />
                                    </div>
                                </div>

                                {/* Row 2: Exp | CVC */}
                                <div className="flex border-b border-input">
                                    <div className="w-1/2 border-r border-input p-3 relative transition-colors focus-within:bg-muted/20">
                                        <Label className="text-xs font-medium text-muted-foreground block mb-1">Expires</Label>
                                        <div className="h-10 w-full">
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
                                                className="h-full w-full border-none focus-visible:ring-0 px-0 bg-transparent"
                                                maxLength={5}
                                            />
                                        </div>
                                    </div>
                                    <div className="w-1/2 p-3 relative transition-colors focus-within:bg-muted/20">
                                        <Label className="text-xs font-medium text-muted-foreground block mb-1">CVC</Label>
                                        <div className="h-10 w-full flex items-center gap-2">
                                            <div className="flex-1 h-full">
                                                <IField
                                                    className="w-full h-full"
                                                    type="cvd"
                                                    account={account}
                                                    options={{ ...options, placeholder: "123" }}
                                                />
                                            </div>
                                            <Lock className="h-4 w-4 text-muted-foreground/50" />
                                        </div>
                                    </div>
                                </div>

                                {/* Row 3: Zip Code */}
                                <div className="p-3 relative transition-colors focus-within:bg-muted/20">
                                    <Label className="text-xs font-medium text-muted-foreground block mb-1">ZIP Code</Label>
                                    <input
                                        value={zip}
                                        onChange={e => setZip(e.target.value)}
                                        placeholder="12345"
                                        className="h-10 w-full bg-transparent border-none outline-none text-sm placeholder:text-muted-foreground/50 font-[Inter]"
                                        required
                                        disabled={loading}
                                    />
                                </div>
                            </div>

                            <div className="flex items-center space-x-2 pt-2">
                                <Switch
                                    id="default-mode"
                                    checked={isDefault}
                                    onCheckedChange={setIsDefault}
                                    disabled={loading}
                                />
                                <Label htmlFor="default-mode" className="text-sm text-muted-foreground">Set as default payment method</Label>
                            </div>
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="ghost" type="button" onClick={() => onOpenChange(false)} disabled={loading}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={loading || !cardFieldReady} className="w-32">
                            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Card"}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
