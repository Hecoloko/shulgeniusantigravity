import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, CreditCard, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { CardknoxPaymentForm } from "@/components/payments/CardknoxPaymentForm";

interface DonationFormProps {
    shulId: string;
    initialCampaignId?: string;
    initialAmount?: string;
    onSuccess?: () => void;
    embedded?: boolean; // If true, hide headers/extra padding if needed
}

interface Campaign {
    id: string;
    name: string;
    description: string | null;
}

interface ProcessorAccount {
    id: string;
    account_name: string;
    processor_id: string;
}

interface CampaignProcessor {
    campaign_id: string;
    processor_account_id: string;
    is_primary: boolean | null;
}

const FREQUENCIES = [
    { value: "monthly", label: "MONTHLY" },
    { value: "monthly_hebrew", label: "MONTHLY (HEBREW)" },
    { value: "weekly", label: "WEEKLY" },
    { value: "daily", label: "DAILY" },
    { value: "quarterly", label: "QUARTERLY" },
];

const DURATION_OPTIONS = [
    { value: "indefinitely", label: "INDEFINITELY" },
    { value: "12", label: "12 MONTHS" },
    { value: "6", label: "6 MONTHS" },
    { value: "custom", label: "CUSTOM" },
];

const INSTALLMENT_OPTIONS = [
    { value: "3", label: "3 MONTHS" },
    { value: "6", label: "6 MONTHS" },
    { value: "12", label: "12 MONTHS" },
    { value: "custom", label: "CUSTOM" },
];

export function DonationForm({ shulId, initialCampaignId, initialAmount, onSuccess, embedded = false }: DonationFormProps) {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [processors, setProcessors] = useState<ProcessorAccount[]>([]);
    const [campaignProcessors, setCampaignProcessors] = useState<CampaignProcessor[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [paymentSuccess, setPaymentSuccess] = useState(false);

    // Form State
    const [selectedCampaign, setSelectedCampaign] = useState(initialCampaignId || "");
    const [activeProcessor, setActiveProcessor] = useState<ProcessorAccount | null>(null);
    const [amount, setAmount] = useState(initialAmount || "");

    const [paymentType, setPaymentType] = useState("one_time");
    // Recurring options
    const [frequency, setFrequency] = useState("monthly");
    const [duration, setDuration] = useState("indefinitely");
    const [customDuration, setCustomDuration] = useState("12");
    const [customDurationFrequency, setCustomDurationFrequency] = useState("monthly");

    // Installment options
    const [installmentDuration, setInstallmentDuration] = useState("3");
    const [customInstallments, setCustomInstallments] = useState("6");
    const [installmentFrequency, setInstallmentFrequency] = useState("monthly");

    // Donor info
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");

    // Payment Method State
    const [useSavedMethod, setUseSavedMethod] = useState(false);
    const [savedMethods, setSavedMethods] = useState<any[]>([]);
    const [selectedMethodId, setSelectedMethodId] = useState("");
    const [user, setUser] = useState<any>(null);

    // Cardknox Form Ref
    const cardknoxFormRef = useRef<any>(null);

    useEffect(() => {
        checkUser();
        if (shulId) {
            fetchData();
        }
    }, [shulId]);

    const checkUser = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
            setUser(user);
            const { data: userData } = await supabase.from('users').select('person_id').eq('id', user.id).single();

            if (userData?.person_id) {
                const { data: person } = await supabase.from('people').select('id, first_name, last_name, email, phone').eq('id', userData.person_id).single();
                if (person) {
                    if (!firstName) setFirstName(person.first_name || '');
                    if (!lastName) setLastName(person.last_name || '');
                    if (!email) setEmail(person.email || '');
                    if (!phone) setPhone(person.phone || '');

                    // Fetch saved methods
                    fetchSavedMethods(person.id);
                }
            }
        }
    };

    const fetchSavedMethods = async (personId: string) => {
        const { data } = await supabase
            .from('sola_payment_methods')
            .select('*')
            .eq('person_id', personId)
            .eq('status', 'active')
            .order('is_default', { ascending: false });

        if (data && data.length > 0) {
            setSavedMethods(data);
            const def = data.find((m: any) => m.is_default) || data[0];
            setSelectedMethodId(def.id);
        }
    };

    const fetchData = async () => {
        setLoading(true);
        try {
            const [campaignsRes, processorsRes] = await Promise.all([
                supabase.from("campaigns").select("id, name, description").eq("shul_id", shulId).eq("is_active", true),
                supabase.from("processor_accounts").select(`id, account_name, processor_id, payment_processors (name, processor_type)`).eq("shul_id", shulId).eq("is_active", true)
            ]);

            const campaignsData = campaignsRes.data || [];
            const processorsData = processorsRes.data || [];
            let campaignProcessorsData: CampaignProcessor[] = [];

            if (campaignsData.length > 0) {
                const { data } = await supabase.from("campaign_processors").select("campaign_id, processor_account_id, is_primary").in("campaign_id", campaignsData.map(c => c.id));
                if (data) campaignProcessorsData = data;
            }

            setCampaigns(campaignsData);
            setProcessors(processorsData);
            setCampaignProcessors(campaignProcessorsData);

            // If initialCampaignId is set, respect it. Else default if not provided via props.
            if (!selectedCampaign && campaignsData.length > 0) {
                if (!initialCampaignId) {
                    setSelectedCampaign(campaignsData[0].id);
                }
            }
        } catch (error) {
            console.error("Error fetching data:", error);
            toast.error("Failed to load donation configuration");
        } finally {
            setLoading(false);
        }
    };

    // Processor Logic
    useEffect(() => {
        if (processors.length === 0) {
            setActiveProcessor(null);
            return;
        }
        let chosen = processors[0];
        if (selectedCampaign && campaignProcessors.length > 0) {
            const campaignMaps = campaignProcessors.filter(cp => cp.campaign_id === selectedCampaign);
            if (campaignMaps.length > 0) {
                const primary = campaignMaps.find(cp => cp.is_primary);
                const targetId = primary ? primary.processor_account_id : campaignMaps[0].processor_account_id;
                const found = processors.find(p => p.id === targetId);
                if (found) chosen = found;
            }
        }
        setActiveProcessor(chosen);
    }, [selectedCampaign, processors, campaignProcessors]);

    const getPaymentPerInstallment = () => {
        if (!amount) return "0.00";
        const numInstallments = installmentDuration === "custom" ? parseInt(customInstallments) || 1 : parseInt(installmentDuration);
        return (parseFloat(amount) / numInstallments).toFixed(2);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedCampaign || !amount || !firstName || !lastName || !email) {
            toast.error("Please fill in all required fields");
            return;
        }

        if (!activeProcessor && processors.length === 0) {
            toast.error("Online donations are not currently available");
            return;
        }

        setSubmitting(true);

        try {
            const isStripe = activeProcessor && (activeProcessor as any).payment_processors?.processor_type === 'stripe';
            let cardTok = "";
            let cvvTok = "";
            let paymentDetails: any = {};

            if (!isStripe && !useSavedMethod) {
                if (!cardknoxFormRef.current) {
                    toast.error("Payment form not initialized");
                    setSubmitting(false);
                    return;
                }
                const tokens = await cardknoxFormRef.current.getTokens();
                cardTok = tokens.cardToken;
                cvvTok = tokens.cvvToken;
                paymentDetails = {
                    cardholder_name: tokens.cardholderName,
                    zip: tokens.zip,
                    exp: tokens.exp
                };
            }

            const campaignName = campaigns.find((c) => c.id === selectedCampaign)?.name || "General";
            const donationAmount = parseFloat(amount);
            let paymentResult, paymentError;

            if (useSavedMethod && selectedMethodId) {
                // Fetch person_id from users table first
                const { data: userData } = await supabase.from('users').select('person_id').eq('id', user.id).single();
                if (!userData?.person_id) throw new Error("User not linked to a person record");

                const res = await supabase.functions.invoke("process-member-donation", {
                    body: {
                        shul_id: shulId,
                        person_id: userData.person_id,
                        amount: donationAmount,
                        campaign_id: selectedCampaign,
                        payment_method_id: selectedMethodId,
                        processor_account_id: activeProcessor?.id || processors[0].id
                    }
                });
                paymentResult = res.data;
                paymentError = res.error;
            } else {
                // Public
                const returnUrl = `${window.location.origin}${window.location.pathname}?success=true&amount=${amount}&email=${email}`;
                const res = await supabase.functions.invoke("process-public-donation", {
                    body: {
                        shul_id: shulId,
                        first_name: firstName,
                        last_name: lastName,
                        email: email.toLowerCase(),
                        phone: phone || null,
                        amount: donationAmount,
                        campaign_id: selectedCampaign,
                        campaign_name: campaignName,
                        processor_account_id: activeProcessor?.id,
                        payment_token: cardTok,
                        cvv_token: cvvTok,
                        return_url: returnUrl,
                        cardholder_name: paymentDetails.cardholder_name,
                        zip: paymentDetails.zip,
                        exp: paymentDetails.exp,
                        payment_type: paymentType,
                        frequency: paymentType === "recurring" ? frequency : null,
                        duration: paymentType === "recurring" ? (duration === "custom" ? customDuration : duration) : null,
                        installments: paymentType === "installments" ? (installmentDuration === "custom" ? customInstallments : installmentDuration) : null,
                    }
                });
                paymentResult = res.data;
                paymentError = res.error;
            }

            if (paymentError) {
                throw new Error(paymentError.message || "Payment failed");
            }

            if (paymentResult?.checkout_url) {
                window.location.href = paymentResult.checkout_url;
                return;
            }

            if (!paymentResult?.success && !paymentResult?.intent_id) throw new Error(paymentResult?.error || "Payment failed");

            setPaymentSuccess(true);
            toast.success("Thank you for your donation!");
            if (onSuccess) onSuccess();

        } catch (error: any) {
            console.error("Donation error:", error);
            toast.error(error.message || "Failed to process donation");
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <div className="p-8 flex justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;

    if (paymentSuccess) {
        return (
            <div className="py-8 text-center animate-in fade-in zoom-in duration-300">
                <CheckCircle className="h-16 w-16 mx-auto mb-4 text-green-500" />
                <h2 className="text-2xl font-bold mb-2">Thank You!</h2>
                <p className="text-muted-foreground mb-6">Your donation of ${parseFloat(amount).toFixed(2)} was successful.</p>
                <Button onClick={() => {
                    setPaymentSuccess(false);
                    setAmount("");
                    if (!initialCampaignId) setSelectedCampaign(campaigns[0]?.id || "");
                }}>Make Another Donation</Button>
            </div>
        );
    }

    // NOTE: This field shell removal is intentional to simplify; using Input directly

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {/* Campaign Select */}
            <div className="space-y-2">
                <Label>Donation for (Drive / Fund)</Label>
                <Select
                    value={selectedCampaign}
                    onValueChange={setSelectedCampaign}
                    disabled={!!initialCampaignId && campaigns.length > 0}
                >
                    <SelectTrigger>
                        <SelectValue placeholder="Select Drive / Fund" />
                    </SelectTrigger>
                    <SelectContent>
                        {campaigns.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>

            {/* Amount */}
            <div className="bg-muted/30 rounded-lg p-4 border">
                <Label className="text-muted-foreground text-xs">AMOUNT</Label>
                <div className="flex items-center gap-2 mt-1">
                    <span className="text-2xl font-bold text-primary">$</span>
                    <Input
                        type="number" min="1" step="0.01" placeholder="0.00"
                        value={amount} onChange={e => setAmount(e.target.value)}
                        className="text-right text-2xl font-bold border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 h-auto"
                    />
                </div>
            </div>

            {/* Payment Type Toggle */}
            <div className="grid grid-cols-3 gap-2">
                {[
                    { value: "one_time", label: "One Time" },
                    { value: "recurring", label: "Recurring" },
                    { value: "installments", label: "Installments" },
                ].map((type) => (
                    <Button
                        key={type.value}
                        type="button"
                        variant={paymentType === type.value ? "default" : "outline"}
                        className={`h-9 text-xs sm:text-sm ${paymentType === type.value ? "bg-primary" : ""}`}
                        onClick={() => setPaymentType(type.value)}
                    >
                        {type.label}
                    </Button>
                ))}
            </div>

            {/* Recurring/Installment options omitted for brevity in this first pass, can copy fully if needed. keeping it simple for now or copy full logic */}
            {paymentType === "recurring" && (
                <div className="space-y-3 p-3 bg-muted/20 rounded-md">
                    <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                            <Label className="text-xs">Frequency</Label>
                            <Select value={frequency} onValueChange={setFrequency}>
                                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>{FREQUENCIES.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Duration</Label>
                            <Select value={duration} onValueChange={setDuration}>
                                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>{DURATION_OPTIONS.map(d => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>
            )}
            {paymentType === "installments" && (
                <div className="space-y-3 p-3 bg-muted/20 rounded-md">
                    <Label className="text-xs">Duration</Label>
                    <div className="grid grid-cols-4 gap-2">
                        {INSTALLMENT_OPTIONS.map((opt) => (
                            <Button key={opt.value} type="button" variant={installmentDuration === opt.value ? "default" : "outline"} className="h-8 text-xs" onClick={() => setInstallmentDuration(opt.value)}>{opt.label}</Button>
                        ))}
                    </div>
                    {amount && <p className="text-xs text-muted-foreground text-center mt-2">${getPaymentPerInstallment()} / payment</p>}
                </div>
            )}


            {/* Donor Info */}
            <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="First Name *" value={firstName} onChange={e => setFirstName(e.target.value)} required />
                    <Input placeholder="Last Name *" value={lastName} onChange={e => setLastName(e.target.value)} required />
                </div>
                <Input type="email" placeholder="Email *" value={email} onChange={e => setEmail(e.target.value)} required />
                <Input type="tel" placeholder="Phone" value={phone} onChange={e => setPhone(e.target.value)} />
            </div>

            {/* Payment Method */}
            <div className="pt-2">
                <div className="flex items-center gap-2 mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                    <CreditCard className="h-4 w-4" /> Payment Method
                </div>
                {savedMethods.length > 0 && (
                    <div className="flex gap-2 mb-3">
                        <Button type="button" size="sm" variant={useSavedMethod ? "default" : "secondary"} onClick={() => setUseSavedMethod(true)} className="flex-1">Saved Card</Button>
                        <Button type="button" size="sm" variant={!useSavedMethod ? "default" : "secondary"} onClick={() => setUseSavedMethod(false)} className="flex-1">New Card</Button>
                    </div>
                )}

                {useSavedMethod && savedMethods.length > 0 ? (
                    <Select value={selectedMethodId} onValueChange={setSelectedMethodId}>
                        <SelectTrigger><SelectValue placeholder="Select card" /></SelectTrigger>
                        <SelectContent>{savedMethods.map((m: any) => <SelectItem key={m.id} value={m.id}>{m.label || `•••• ${m.last4}`}</SelectItem>)}</SelectContent>
                    </Select>
                ) : (
                    <div className="border rounded-md p-4 bg-background">
                        {activeProcessor && activeProcessor.processor_id && (
                            (activeProcessor as any).payment_processors?.processor_type === "stripe" ? (
                                <div className="text-center p-4 text-muted-foreground">Redirecting to Stripe Checkout securely...</div>
                            ) : (
                                <CardknoxPaymentForm
                                    ref={cardknoxFormRef}
                                    processorAccountId={activeProcessor.id}
                                />
                            )
                        )}
                    </div>
                )}
            </div>

            <Button type="submit" className="w-full h-12 text-lg font-bold" disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                Donate {amount ? `$${amount}` : ""}
            </Button>
        </form>
    );
}
