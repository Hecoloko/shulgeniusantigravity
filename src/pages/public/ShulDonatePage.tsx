import { useState, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import IField from "@cardknox/react-ifields";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Heart, CreditCard, Lock, CheckCircle } from "lucide-react";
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

export default function ShulDonatePage() {
  const { shul } = useOutletContext<ShulContext>();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [processors, setProcessors] = useState<ProcessorAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const [selectedCampaign, setSelectedCampaign] = useState("");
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

  // Cardknox iFields - SECURITY: Only stores iFields key, never Transaction Key
  const [solaConfig, setSolaConfig] = useState<SolaConfig | null>(null);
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
    if (shul?.id) {
      fetchData();
    }
  }, [shul?.id]);

  const fetchData = async () => {
    const [campaignsRes, processorsRes] = await Promise.all([
      supabase
        .from('campaigns')
        .select('id, name, description')
        .eq('shul_id', shul.id)
        .eq('is_active', true),
      supabase
        .from('processor_accounts')
        .select('id, account_name, processor_id')
        .eq('shul_id', shul.id)
        .eq('is_active', true),
    ]);

    if (campaignsRes.data) {
      setCampaigns(campaignsRes.data);
      if (campaignsRes.data.length > 0) {
        setSelectedCampaign(campaignsRes.data[0].id);
      }
    }
    if (processorsRes.data && processorsRes.data.length > 0) {
      setProcessors(processorsRes.data);
      fetchSolaConfig(processorsRes.data[0].id);
    }
    setLoading(false);
  };

  const fetchSolaConfig = async (processorId: string) => {
    try {
      // SECURITY: Use sola-config edge function which only returns iFields key
      // This ensures the Transaction Key (xKey) never reaches the browser
      const { data, error } = await supabase.functions.invoke('sola-config', {
        body: { processor_account_id: processorId }
      });

      if (error) throw error;
      
      if (data?.ifieldsKey) {
        setSolaConfig(data);
      }
    } catch (error: any) {
      console.error('Error fetching Sola config:', error);
    }
  };

  // Account configuration for iFields - uses only the iFields key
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
      height: "42px",
      border: "1px solid #e2e8f0",
      borderRadius: "8px",
      padding: "0 14px",
      fontSize: "15px",
      fontFamily: "inherit",
      backgroundColor: "#ffffff",
      color: "#1a202c",
      boxSizing: "border-box",
      outline: "none",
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

  const getPaymentPerInstallment = () => {
    if (!amount) return "0.00";
    const numInstallments = installmentDuration === "custom" 
      ? parseInt(customInstallments) || 1 
      : parseInt(installmentDuration);
    return (parseFloat(amount) / numInstallments).toFixed(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedCampaign || !amount || !firstName || !lastName || !email) {
      toast.error("Please fill in all required fields");
      return;
    }

    if (!cardholderName || !zip) {
      toast.error("Please fill in cardholder name and ZIP code");
      return;
    }

    if (processors.length === 0 || !solaConfig) {
      toast.error("Online donations are not currently available");
      return;
    }

    setSubmitting(true);

    try {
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

      const campaignName = campaigns.find(c => c.id === selectedCampaign)?.name || 'General';
      const donationAmount = parseFloat(amount);

      // Process donation via public edge function (handles person/invoice creation with service role)
      const { data: paymentResult, error: paymentError } = await supabase.functions.invoke(
        "process-public-donation",
        {
          body: {
            shul_id: shul.id,
            first_name: firstName,
            last_name: lastName,
            email: email.toLowerCase(),
            phone: phone || null,
            amount: donationAmount,
            campaign_id: selectedCampaign,
            campaign_name: campaignName,
            processor_account_id: processors[0].id,
            payment_token: cardToken,
            cvv_token: cvvToken,
            cardholder_name: cardholderName,
            zip: zip,
            payment_type: paymentType,
            frequency: paymentType === 'recurring' ? frequency : null,
            duration: paymentType === 'recurring' ? (duration === 'custom' ? customDuration : duration) : null,
            installments: paymentType === 'installments' ? (installmentDuration === 'custom' ? customInstallments : installmentDuration) : null,
          },
        }
      );

      if (paymentError) throw paymentError;

      if (!paymentResult?.success) {
        throw new Error(paymentResult?.error || "Payment failed");
      }

      setPaymentSuccess(true);
      toast.success("Thank you for your donation!");

    } catch (error: any) {
      console.error('Donation error:', error);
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
              <p className="text-sm text-muted-foreground mb-6">
                A receipt has been sent to {email}
              </p>
              <Button onClick={() => {
                setPaymentSuccess(false);
                setAmount("");
                setFirstName("");
                setLastName("");
                setEmail("");
                setPhone("");
                setCardholderName("");
                setZip("");
                setCardToken("");
                setCvvToken("");
              }}>
                Make Another Donation
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const selectedCampaignData = campaigns.find(c => c.id === selectedCampaign);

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
                <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
                  <SelectTrigger className="h-12 border-primary/30">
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
                              <SelectItem key={n} value={n.toString()}>{n}</SelectItem>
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
                              <SelectItem key={n} value={n.toString()}>{n}</SelectItem>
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

                {solaConfig && account ? (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium text-muted-foreground">Cardholder Name</Label>
                      <Input
                        placeholder="Name on card"
                        value={cardholderName}
                        onChange={(e) => setCardholderName(e.target.value)}
                        className="h-11 bg-muted/30 border-border/50 focus:border-primary/50"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium text-muted-foreground">Card Number</Label>
                      <div className="rounded-lg overflow-hidden border border-border/50 bg-muted/30">
                        <IField
                          ref={cardFieldRef}
                          type="card"
                          account={account}
                          options={iFieldOptions}
                          onToken={handleCardToken}
                          onUpdate={handleCardUpdate}
                          onLoad={() => setCardFieldReady(true)}
                        />
                      </div>
                      {cardIssuer && (
                        <p className="text-xs text-muted-foreground capitalize mt-1">{cardIssuer}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-muted-foreground">CVV</Label>
                        <div className="rounded-lg overflow-hidden border border-border/50 bg-muted/30">
                          <IField
                            ref={cvvFieldRef}
                            type="cvv"
                            account={account}
                            options={iFieldOptions}
                            onToken={handleCvvToken}
                            onLoad={() => setCvvFieldReady(true)}
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-muted-foreground">ZIP Code</Label>
                        <Input
                          value={zip}
                          onChange={(e) => setZip(e.target.value)}
                          placeholder="12345"
                          className="h-11 bg-muted/30 border-border/50 focus:border-primary/50"
                          required
                        />
                      </div>
                    </div>
                    
                    <p className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1 pt-2">
                      <Lock className="h-3 w-3" />
                      Secure payment processed by Cardknox
                    </p>
                  </div>
                ) : (
                  <Alert>
                    <AlertDescription>
                      Online payments are being configured. Please check back later.
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                className="w-full h-14 text-lg font-semibold bg-primary"
                disabled={submitting || !solaConfig}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  `Donate ${amount ? `$${parseFloat(amount).toFixed(2)}` : ""}`
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
