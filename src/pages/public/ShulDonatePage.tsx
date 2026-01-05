import { useState, useEffect, useRef, useCallback } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { CardknoxPaymentForm } from "@/components/payments/CardknoxPaymentForm";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, CreditCard, Lock, CheckCircle, Smartphone, Calendar, User, Hash } from "lucide-react";
import { toast } from "sonner";

interface ShulContext {
  shul: {
    id: string;
    name: string;
  };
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

interface TokenData {
  xToken: string;
  xTokenType: string;
}

interface SolaConfig {
  ifieldsKey: string;
  softwareName: string;
  softwareVersion: string;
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

interface CampaignProcessor {
  campaign_id: string;
  processor_account_id: string;
  is_primary: boolean | null;
}

export default function ShulDonatePage() {
  const { shul } = useOutletContext<ShulContext>();
  const [searchParams] = useSearchParams();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [processors, setProcessors] = useState<ProcessorAccount[]>([]);
  const [campaignProcessors, setCampaignProcessors] = useState<CampaignProcessor[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const [selectedCampaign, setSelectedCampaign] = useState("");
  const [activeProcessor, setActiveProcessor] = useState<ProcessorAccount | null>(null);

  const [amount, setAmount] = useState("");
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
  const [cardToken, setCardToken] = useState("");
  const [cvvToken, setCvvToken] = useState("");
  const [user, setUser] = useState<any>(null);

  // Cardknox Form Ref
  const cardknoxFormRef = useRef<any>(null);

  useEffect(() => {
    // Check for Stripe Success Return
    const success = searchParams.get('success');
    const sessionId = searchParams.get('session_id');
    const paramAmount = searchParams.get('amount');
    const paramEmail = searchParams.get('email');

    if (success === 'true' && sessionId) {
      if (paramAmount) setAmount(paramAmount);
      if (paramEmail) setEmail(paramEmail);
      setPaymentSuccess(true);
      // Optional: Verify session with backend here if stricter security needed
    }

    checkUser();
    if (shul?.id) {
      fetchData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shul?.id, searchParams]); // Added searchParams to dependency

  const checkUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setUser(user);
      // Look up person_id for this user in this shul (if necessary)
      // Usually, logged in user -> public.people (via user_id)
      // We'll fetch their saved methods
      const { data: person } = await supabase.from('people').select('id, first_name, last_name, email, phone').eq('user_id', user.id).single();
      if (person) {
        // Only auto-fill if not already set by URL params (priority to URL for success state)
        if (!firstName && !searchParams.get('success')) setFirstName(person.first_name || '');
        if (!lastName && !searchParams.get('success')) setLastName(person.last_name || '');
        if (!email && !searchParams.get('success')) setEmail(person.email || '');
        if (!phone) setPhone(person.phone || '');

        fetchSavedMethods(person.id);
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
      // If default exists, select it
      const def = data.find((m: any) => m.is_default) || data[0];
      setSelectedMethodId(def.id);
    }
  };



  const fetchData = async () => {
    setLoading(true);

    try {
      // Parallel Data Fetching
      const [campaignsRes, processorsRes] = await Promise.all([
        supabase
          .from("campaigns")
          .select("id, name, description")
          .eq("shul_id", shul.id)
          .eq("is_active", true),
        supabase
          .from("processor_accounts")
          .select(`
              id, 
              account_name, 
              processor_id,
              payment_processors (
                name,
                processor_type
              )
            `)
          .eq("shul_id", shul.id)
          .eq("is_active", true)
      ]);

      if (campaignsRes.error) throw campaignsRes.error;
      if (processorsRes.error) throw processorsRes.error;

      const campaignsData = campaignsRes.data || [];
      const processorsData = processorsRes.data || [];

      // Dependent Fetch: Campaign Processors
      // We only fetch this IF we have campaigns.
      let campaignProcessorsData: CampaignProcessor[] = [];

      if (campaignsData.length > 0) {
        const { data, error } = await supabase
          .from("campaign_processors")
          .select("campaign_id, processor_account_id, is_primary")
          .in("campaign_id", campaignsData.map(c => c.id));

        if (error) console.error("Error fetching campaign processors", error); // Non-fatal
        if (data) campaignProcessorsData = data;
      }

      setCampaigns(campaignsData);
      setProcessors(processorsData);
      setCampaignProcessors(campaignProcessorsData);

      // Set initial campaign
      let initialCampaignId = "";
      const paramId = searchParams.get('campaignId') || searchParams.get('campaign') || searchParams.get('campaign_id');
      if (campaignsData && campaignsData.length > 0) {
        if (paramId && campaignsData.find(c => c.id === paramId)) {
          initialCampaignId = paramId;
        } else {
          initialCampaignId = campaignsData[0].id;
        }
        setSelectedCampaign(initialCampaignId);
      }

    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to load donation data");
    } finally {
      setLoading(false);
    }
  };

  // Determine Active Processor Logic
  useEffect(() => {
    if (processors.length === 0) {
      setActiveProcessor(null);
      return;
    }

    // Default to the first global processor (natural order from DB / fetch)
    // IMPORTANT: We explicitly REMOVED the "Prioritize Cardknox" sort.
    // So this will respect the database order or however it was returned (usually created_at or just reliable index 0).
    // If the user desires a specific global default, we might need a "is_default" on processor_accounts, but for now assuming first is fine or 'last updated'.
    let chosen = processors[0];

    // Check for Campaign Override
    if (selectedCampaign && campaignProcessors.length > 0) {
      // Find entries for this campaign
      const campaignMaps = campaignProcessors.filter(cp => cp.campaign_id === selectedCampaign);

      if (campaignMaps.length > 0) {
        // If there's a "primary" for this campaign, use it
        const primary = campaignMaps.find(cp => cp.is_primary);
        const targetId = primary ? primary.processor_account_id : campaignMaps[0].processor_account_id;

        const found = processors.find(p => p.id === targetId);
        if (found) {
          chosen = found;
        }
      }
    }

    setActiveProcessor(chosen);
    console.log("Active Processor Switched to:", chosen.account_name, (chosen as any).payment_processors?.processor_type);

  }, [selectedCampaign, processors, campaignProcessors]);

  // Sola/Cardknox config logic is now handled inside CardknoxPaymentForm



  // Removed obsolete local iFields styling and helpers

  // Removed obsolete token handlers (getCardToken etc) as they are now in the component

  const getPaymentPerInstallment = () => {
    if (!amount) return "0.00";
    const numInstallments =
      installmentDuration === "custom" ? parseInt(customInstallments) || 1 : parseInt(installmentDuration);
    return (parseFloat(amount) / numInstallments).toFixed(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Submit clicked");

    if (!selectedCampaign || !amount || !firstName || !lastName || !email) {
      console.log("Validation failed", { selectedCampaign, amount, firstName, lastName, email });
      toast.error("Please fill in all required fields");
      return;
    }

    console.log("Validation passed");

    // Validation Helpers
    const validateExpiry = (exp: string) => {
      if (!/^\d{2}\/\d{2}$/.test(exp)) return false;
      const [month, year] = exp.split('/').map(Number);
      if (month < 1 || month > 12) return false;

      const now = new Date();
      const currentYear = parseInt(now.getFullYear().toString().slice(-2));
      const currentMonth = now.getMonth() + 1;

      if (year < currentYear) return false;
      if (year === currentYear && month < currentMonth) return false;
      return true;
    };

    const isStripe = activeProcessor && (activeProcessor as any).payment_processors?.processor_type === 'stripe';

    // Cardknox Specific Validation
    if (!isStripe && !useSavedMethod) {
      // Component validates itself when getTokens() is called
    }

    if (!activeProcessor && processors.length === 0) {
      console.log("No processors found");
      toast.error("Online donations are not currently available");
      return;
    }

    // prevent "timing" issues with old tokens
    setCardToken("");
    setCvvToken("");

    setSubmitting(true);
    console.log("Set submitting true");

    try {
      let cardTok = "";
      let cvvTok = "";

      let paymentDetails: any = {};

      if (!isStripe && !useSavedMethod) {
        // tokenization (via ref)
        if (!cardknoxFormRef.current) {
          toast.error("Payment form not initialized");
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
        // ... (member donation logic unchanged)
        // (Assume logic is same)
        const { data: person } = await supabase.from('people').select('id').eq('user_id', user.id).single();

        const res = await supabase.functions.invoke("process-member-donation", {
          body: {
            shul_id: shul.id,
            person_id: person.id,
            amount: donationAmount,
            campaign_id: selectedCampaign,
            payment_method_id: selectedMethodId,
            processor_account_id: activeProcessor?.id || processors[0].id // Fallback just in case
          }
        });
        paymentResult = res.data;
        paymentError = res.error;

      } else {
        // Public/One-time Logic
        // Construct clean return URL
        const returnUrl = `${window.location.origin}${window.location.pathname}`;

        const res = await supabase.functions.invoke("process-public-donation", {
          body: {
            shul_id: shul.id,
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
            return_url: returnUrl, // Pass current page URL for redirect
            cardholder_name: paymentDetails.cardholder_name,
            zip: paymentDetails.zip,
            exp: paymentDetails.exp,
            payment_type: paymentType,
            frequency: paymentType === "recurring" ? frequency : null,
            duration: paymentType === "recurring" ? (duration === "custom" ? customDuration : duration) : null,
            installments:
              paymentType === "installments"
                ? installmentDuration === "custom"
                  ? customInstallments
                  : installmentDuration
                : null,
          },
        });
        paymentResult = res.data;
        paymentError = res.error;
      }

      if (paymentError) {
        console.error("Payment Error Object:", paymentError);
        // Try to parse detailed error from context if available
        let errorMessage = paymentError.message;
        try {
          if (paymentError.context && typeof paymentError.context.json === 'function') {
            const errData = await paymentError.context.json();
            console.error("Parsed Error Data:", errData);
            if (errData && errData.error) {
              errorMessage = errData.error;
            }
          }
        } catch (e) {
          console.log("Could not parse detailed error", e);
        }
        throw new Error(errorMessage || "Donation failed");
      }

      if (paymentResult?.checkout_url) {
        window.location.href = paymentResult.checkout_url;
        return;
      }

      if (!paymentResult?.success && !paymentResult?.intent_id) throw new Error(paymentResult?.error || "Payment failed");

      setPaymentSuccess(true);
      toast.success("Thank you for your donation!");
    } catch (error: any) {
      console.error("Donation error:", error);
      toast.error(error.message || "Failed to process donation");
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

  if (paymentSuccess) {
    return (
      <div className="py-12">
        <div className="container mx-auto px-4 max-w-md">
          <Card>
            <CardContent className="py-12 text-center">
              <CheckCircle className="h-16 w-16 mx-auto mb-4 text-green-500" />
              <h2 className="text-2xl font-bold mb-2">Thank You!</h2>
              <p className="text-muted-foreground mb-2">
                Your donation of ${parseFloat(amount).toFixed(2)} has been processed successfully.
              </p>
              <p className="text-sm text-muted-foreground mb-6">A receipt has been sent to {email}</p>
              <Button
                onClick={() => {
                  setPaymentSuccess(false);
                  setAmount("");
                  setFirstName("");
                  setLastName("");
                  setEmail("");
                  setPhone("");
                  setCardToken("");
                  setCvvToken("");
                }}
              >
                Make Another Donation
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const FieldShell = ({ children, disabled }: { children: React.ReactNode; disabled?: boolean }) => (
    <div
      className={[
        "relative h-11 w-full rounded-md border border-input bg-background text-sm shadow-sm transition-colors",
        "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 ring-offset-background",
        "bg-white dark:bg-muted/10 border-border hover:border-primary/50", // cleaner background
        "overflow-hidden",
        disabled ? "opacity-60 pointer-events-none" : "",
      ].join(" ")}
    >
      <div className="h-full w-full">{children}</div>
    </div>
  );

  return (
    <div className="py-12">
      <div className="container mx-auto px-4 max-w-2xl">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-primary mb-2">DONATE</h1>
        </div>

        <Card className="border-0 shadow-lg">
          <CardContent className="p-6 space-y-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Campaign Selection */}
              <div className="space-y-2">
                <Select
                  value={selectedCampaign}
                  onValueChange={setSelectedCampaign}
                  disabled={campaigns.length === 1 || !!(searchParams.get('campaignId') || searchParams.get('campaign') || searchParams.get('campaign_id'))}
                >
                  <SelectTrigger
                    className={`h-12 border-primary/30 ${(campaigns.length === 1 || searchParams.get('campaignId') || searchParams.get('campaign') || searchParams.get('campaign_id')) ? 'bg-muted/50 cursor-not-allowed opacity-80' : ''}`}
                    disabled={campaigns.length === 1 || !!(searchParams.get('campaignId') || searchParams.get('campaign') || searchParams.get('campaign_id'))}
                  >
                    <span className="text-muted-foreground mr-2">Donation for:</span>
                    <SelectValue placeholder="Choose a campaign" />
                  </SelectTrigger>
                  <SelectContent className="bg-background">
                    {campaigns.map((campaign) => (
                      <SelectItem key={campaign.id} value={campaign.id}>
                        {campaign.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Amount */}
              <div className="bg-muted/50 rounded-lg p-4">
                <Label className="text-sm text-muted-foreground">Amount</Label>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-bold text-primary">$</span>
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="text-right text-2xl font-bold border-0 bg-transparent text-primary focus-visible:ring-0 w-32"
                    required
                  />
                </div>
              </div>

              {/* Payment Type Toggle */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: "one_time", label: "ONE TIME" },
                  { value: "recurring", label: "RECURRING" },
                  { value: "installments", label: "INSTALLMENTS" },
                ].map((type) => (
                  <Button
                    key={type.value}
                    type="button"
                    variant={paymentType === type.value ? "default" : "outline"}
                    className={`h-12 text-sm font-semibold ${paymentType === type.value ? "bg-primary" : ""}`}
                    onClick={() => setPaymentType(type.value)}
                  >
                    {type.label}
                  </Button>
                ))}
              </div>

              {/* Recurring Options */}
              {paymentType === "recurring" && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <Label className="text-sm font-semibold text-center block">FREQUENCY</Label>
                  <div className="grid grid-cols-5 gap-2">
                    {FREQUENCIES.map((freq) => (
                      <Button
                        key={freq.value}
                        type="button"
                        variant={frequency === freq.value ? "default" : "outline"}
                        className={`h-10 text-xs font-medium ${frequency === freq.value ? "bg-primary" : ""}`}
                        onClick={() => setFrequency(freq.value)}
                      >
                        {freq.label}
                      </Button>
                    ))}
                  </div>

                  <Label className="text-sm font-semibold text-center block">FOR</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {DURATION_OPTIONS.map((opt) => (
                      <Button
                        key={opt.value}
                        type="button"
                        variant={duration === opt.value ? "default" : "outline"}
                        className={`h-10 text-xs font-medium ${duration === opt.value ? "bg-primary" : ""}`}
                        onClick={() => setDuration(opt.value)}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>

                  {duration === "custom" && (
                    <div className="grid grid-cols-2 gap-4 pt-2">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Duration</Label>
                        <Select value={customDuration} onValueChange={setCustomDuration}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-background">
                            {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => (
                              <SelectItem key={n} value={n.toString()}>
                                {n}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Frequency</Label>
                        <Select value={customDurationFrequency} onValueChange={setCustomDurationFrequency}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-background">
                            <SelectItem value="monthly">Monthly</SelectItem>
                            <SelectItem value="monthly_hebrew">Monthly (Hebrew)</SelectItem>
                            <SelectItem value="weekly">Weekly</SelectItem>
                            <SelectItem value="daily">Daily</SelectItem>
                            <SelectItem value="quarterly">Quarterly</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Installment Options */}
              {paymentType === "installments" && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="grid grid-cols-4 gap-2">
                    {INSTALLMENT_OPTIONS.map((opt) => (
                      <Button
                        key={opt.value}
                        type="button"
                        variant={installmentDuration === opt.value ? "default" : "outline"}
                        className={`h-10 text-xs font-medium ${installmentDuration === opt.value ? "bg-primary" : ""}`}
                        onClick={() => setInstallmentDuration(opt.value)}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>

                  {installmentDuration === "custom" && (
                    <div className="grid grid-cols-2 gap-4 pt-2">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Duration</Label>
                        <Select value={customInstallments} onValueChange={setCustomInstallments}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-background">
                            {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => (
                              <SelectItem key={n} value={n.toString()}>
                                {n}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Frequency</Label>
                        <Select value={installmentFrequency} onValueChange={setInstallmentFrequency}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-background">
                            <SelectItem value="monthly">Monthly</SelectItem>
                            <SelectItem value="monthly_hebrew">Monthly (Hebrew)</SelectItem>
                            <SelectItem value="weekly">Weekly</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}

                  {amount && (
                    <p className="text-sm text-muted-foreground text-center">
                      ${getPaymentPerInstallment()} per payment
                    </p>
                  )}
                </div>
              )}

              {/* Donor Information */}
              <div className="space-y-3 pt-4">
                <h3 className="font-semibold text-center text-sm tracking-wider">YOUR DETAILS</h3>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="First Name *"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="h-10"
                    required
                  />
                  <Input
                    placeholder="Last Name *"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="h-10"
                    required
                  />
                </div>
                <Input
                  type="email"
                  placeholder="Email *"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10"
                  required
                />
                <Input
                  type="tel"
                  placeholder="Phone (Optional)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-10"
                />
              </div>

              {/* Credit Card Section */}
              <div className="space-y-4 pt-6 border-t">
                <div className="flex items-center justify-center gap-2 pb-2">
                  <CreditCard className="h-4 w-4 text-primary" />
                  <h3 className="font-semibold text-sm tracking-wider">PAYMENT METHOD</h3>
                </div>

                {savedMethods.length > 0 && (
                  <div className="pb-4 border-b">
                    <div className="flex items-center space-x-2 mb-4">
                      <Button
                        type="button"
                        variant={useSavedMethod ? "default" : "outline"}
                        onClick={() => setUseSavedMethod(true)}
                        className="flex-1"
                      >
                        Saved Card
                      </Button>
                      <Button
                        type="button"
                        variant={!useSavedMethod ? "default" : "outline"}
                        onClick={() => setUseSavedMethod(false)}
                        className="flex-1"
                      >
                        Check / New Card
                      </Button>
                    </div>

                    {useSavedMethod && (
                      <div className="space-y-4 animate-in fade-in">
                        <Label>Select Payment Method</Label>
                        <Select value={selectedMethodId} onValueChange={setSelectedMethodId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select card..." />
                          </SelectTrigger>
                          <SelectContent>
                            {savedMethods.map((m: any) => (
                              <SelectItem key={m.id} value={m.id}>
                                {m.label || `${m.brand} •••• ${m.last4}`} {m.is_default && "(Default)"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                )}

                {!useSavedMethod && activeProcessor && (
                  (activeProcessor as any).payment_processors?.processor_type === 'stripe' ? (
                    <div className="space-y-4">
                      <Alert className="bg-blue-50 border-blue-200">
                        <AlertDescription className="text-blue-800">
                          You will be redirected to Stripe to securely complete your donation.
                        </AlertDescription>
                      </Alert>
                    </div>
                  ) : (
                    <div className="space-y-4 pt-2">
                      <CardknoxPaymentForm
                        ref={cardknoxFormRef}
                        processorAccountId={activeProcessor.id}
                        disabled={submitting}
                      />
                    </div>
                  )
                )}

                {!useSavedMethod && processors.length === 0 && (
                  <Alert>
                    <AlertDescription>
                      Online payments are being configured.
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                className="w-full h-14 text-lg font-semibold bg-primary shadow-lg hover:shadow-xl transition-all"
                disabled={submitting || (
                  !((activeProcessor && (activeProcessor as any).payment_processors?.processor_type === 'stripe') || (activeProcessor) || (useSavedMethod && selectedMethodId))
                )}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  activeProcessor && (activeProcessor as any).payment_processors?.processor_type === 'stripe'
                    ? `Proceed to Payment ${amount ? `($${parseFloat(amount).toFixed(2)})` : ""}`
                    : `Donate ${amount ? `$${parseFloat(amount).toFixed(2)}` : ""}`
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
