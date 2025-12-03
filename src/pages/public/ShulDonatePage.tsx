import { useState, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import IField from "@cardknox/react-ifields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Heart, CreditCard, Building2, Lock, CheckCircle } from "lucide-react";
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
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [installments, setInstallments] = useState("3");
  const [frequency, setFrequency] = useState("monthly");

  // Donor info
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Cardknox iFields
  const [xKey, setXKey] = useState("");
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
    fetchData();
  }, [shul.id]);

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
      // Fetch Cardknox key for the first processor
      fetchProcessorKey(processorsRes.data[0].id);
    }
    setLoading(false);
  };

  const fetchProcessorKey = async (processorId: string) => {
    try {
      const { data, error } = await supabase
        .rpc('decrypt_processor_credentials', {
          p_processor_account_id: processorId
        });

      if (error) throw error;
      
      const credentials = data as any;
      if (credentials?.xIFieldsKey) {
        setXKey(credentials.xIFieldsKey);
      }
    } catch (error: any) {
      console.error('Error fetching processor key:', error);
    }
  };

  const account = {
    xKey: xKey,
    xSoftwareName: "ShulGenius",
    xSoftwareVersion: "1.0",
  };

  const iFieldOptions = {
    enableLogging: false,
    autoFormat: true,
    autoFormatSeparator: " ",
    iFieldstyle: {
      width: "100%",
      height: "44px",
      border: "1px solid hsl(var(--input))",
      borderRadius: "6px",
      padding: "10px 12px",
      fontSize: "16px",
      backgroundColor: "hsl(var(--background))",
      color: "hsl(var(--foreground))",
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

    if (processors.length === 0 || !xKey) {
      toast.error("Online donations are not currently available");
      return;
    }

    setSubmitting(true);

    try {
      // Get tokens from iFields
      if (cardFieldRef.current) {
        cardFieldRef.current.getToken();
      }
      if (cvvFieldRef.current) {
        cvvFieldRef.current.getToken();
      }

      // Wait for tokens
      await new Promise((resolve) => setTimeout(resolve, 1000));

      if (!cardToken) {
        toast.error("Unable to process card. Please try again.");
        setSubmitting(false);
        return;
      }

      // Create or find person
      const { data: existingPerson } = await supabase
        .from('people')
        .select('id')
        .eq('shul_id', shul.id)
        .eq('email', email.toLowerCase())
        .single();

      let personId: string;

      if (existingPerson) {
        personId = existingPerson.id;
      } else {
        const { data: newPerson, error: personError } = await supabase
          .from('people')
          .insert({
            shul_id: shul.id,
            first_name: firstName,
            last_name: lastName,
            email: email.toLowerCase(),
            phone: phone || null,
          })
          .select('id')
          .single();

        if (personError) throw personError;
        personId = newPerson.id;
      }

      // Create invoice
      const invoiceNumber = `DON-${Date.now().toString(36).toUpperCase()}`;
      const donationAmount = parseFloat(amount);
      const campaignName = campaigns.find(c => c.id === selectedCampaign)?.name;

      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .insert({
          shul_id: shul.id,
          person_id: personId,
          invoice_number: invoiceNumber,
          total_amount: donationAmount,
          balance_due: donationAmount,
          status: 'sent',
          notes: `Online Donation - ${campaignName}`,
        })
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice item
      await supabase.from('invoice_items').insert({
        invoice_id: invoice.id,
        description: `Donation to ${campaignName}`,
        quantity: 1,
        unit_price: donationAmount,
        total_amount: donationAmount,
        campaign_id: selectedCampaign,
      });

      // Process payment via edge function
      const { data: paymentResult, error: paymentError } = await supabase.functions.invoke(
        "process-cardknox-payment",
        {
          body: {
            invoice_id: invoice.id,
            amount: donationAmount,
            processor_account_id: processors[0].id,
            payment_token: cardToken,
            cvv_token: cvvToken,
            name: cardholderName,
            zip: zip,
            campaign_id: selectedCampaign,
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
          <Heart className="h-12 w-12 mx-auto mb-4 text-accent" />
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Make a Donation</h1>
          <p className="text-muted-foreground">Support {shul.name} with your generous contribution</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Donation Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Campaign Selection */}
              <div className="space-y-2">
                <Label htmlFor="campaign">Select Campaign</Label>
                <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
                  <SelectTrigger>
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
                {selectedCampaignData?.description && (
                  <p className="text-sm text-muted-foreground">{selectedCampaignData.description}</p>
                )}
              </div>

              {/* Amount */}
              <div className="space-y-2">
                <Label htmlFor="amount">Amount *</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input
                    id="amount"
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="pl-8 text-2xl h-14"
                    required
                  />
                </div>
              </div>

              {/* Payment Type */}
              <div className="space-y-2">
                <Label>Payment Type</Label>
                <Tabs value={paymentType} onValueChange={setPaymentType}>
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="one_time">One Time</TabsTrigger>
                    <TabsTrigger value="recurring">Recurring</TabsTrigger>
                    <TabsTrigger value="installments">Installments</TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="recurring" className="mt-4">
                    <Select value={frequency} onValueChange={setFrequency}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-background">
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="yearly">Yearly</SelectItem>
                      </SelectContent>
                    </Select>
                  </TabsContent>
                  
                  <TabsContent value="installments" className="mt-4">
                    <Select value={installments} onValueChange={setInstallments}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-background">
                        <SelectItem value="3">3 Payments</SelectItem>
                        <SelectItem value="6">6 Payments</SelectItem>
                        <SelectItem value="12">12 Payments</SelectItem>
                      </SelectContent>
                    </Select>
                    {amount && (
                      <p className="text-sm text-muted-foreground mt-2">
                        ${(parseFloat(amount) / parseInt(installments)).toFixed(2)} per payment
                      </p>
                    )}
                  </TabsContent>
                </Tabs>
              </div>

              {/* Donor Information */}
              <div className="space-y-4 pt-4 border-t">
                <h3 className="font-semibold">Your Information</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First Name *</Label>
                    <Input
                      id="firstName"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Last Name *</Label>
                    <Input
                      id="lastName"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email *</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone (Optional)</Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              {/* Credit Card Section */}
              <div className="space-y-4 pt-4 border-t">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold">Payment Details</h3>
                </div>

                <Alert>
                  <Lock className="h-4 w-4" />
                  <AlertDescription>
                    Your payment is secure. Card details are encrypted and never stored.
                  </AlertDescription>
                </Alert>

                {xKey ? (
                  <>
                    <div className="space-y-2">
                      <Label>Cardholder Name *</Label>
                      <Input
                        value={cardholderName}
                        onChange={(e) => setCardholderName(e.target.value)}
                        placeholder="Name on card"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Card Number *</Label>
                      <IField
                        ref={cardFieldRef}
                        type="card"
                        account={account}
                        options={iFieldOptions}
                        onLoad={() => setCardFieldReady(true)}
                        onToken={handleCardToken}
                        onUpdate={handleCardUpdate}
                        onError={(error) => console.error("Card error:", error)}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>CVV *</Label>
                        <IField
                          ref={cvvFieldRef}
                          type="cvv"
                          account={account}
                          options={iFieldOptions}
                          issuer={cardIssuer}
                          onLoad={() => setCvvFieldReady(true)}
                          onToken={handleCvvToken}
                          onError={(error) => console.error("CVV error:", error)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>ZIP Code *</Label>
                        <Input
                          value={zip}
                          onChange={(e) => setZip(e.target.value)}
                          placeholder="12345"
                          maxLength={10}
                          required
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <Alert>
                    <AlertDescription>
                      Payment processing is being configured. Please try again later or contact the shul.
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                size="lg"
                className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
                disabled={submitting || campaigns.length === 0 || !xKey || !cardFieldReady || !cvvFieldReady}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Heart className="h-5 w-5 mr-2" />
                    Donate {amount && `$${parseFloat(amount).toFixed(2)}`}
                  </>
                )}
              </Button>

              <p className="text-xs text-muted-foreground text-center">
                🔒 PCI-compliant payment processing via Cardknox
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
