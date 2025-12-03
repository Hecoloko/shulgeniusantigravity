import { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Heart, CreditCard, Building2 } from "lucide-react";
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

export default function ShulDonatePage() {
  const { shul } = useOutletContext<ShulContext>();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [processors, setProcessors] = useState<ProcessorAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [selectedCampaign, setSelectedCampaign] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentType, setPaymentType] = useState("one_time");
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [installments, setInstallments] = useState("3");
  const [frequency, setFrequency] = useState("monthly");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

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
    if (processorsRes.data) {
      setProcessors(processorsRes.data);
    }
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedCampaign || !amount || !firstName || !lastName || !email) {
      toast.error("Please fill in all required fields");
      return;
    }

    if (processors.length === 0) {
      toast.error("Online donations are not currently available");
      return;
    }

    setSubmitting(true);

    try {
      // Create or find person
      const { data: existingPerson } = await supabase
        .from('people')
        .select('id')
        .eq('shul_id', shul.id)
        .eq('email', email)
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
            email: email,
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

      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .insert({
          shul_id: shul.id,
          person_id: personId,
          invoice_number: invoiceNumber,
          total_amount: donationAmount,
          balance_due: donationAmount,
          status: 'sent',
          notes: `Online Donation - ${campaigns.find(c => c.id === selectedCampaign)?.name}`,
        })
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice item
      await supabase.from('invoice_items').insert({
        invoice_id: invoice.id,
        description: `Donation to ${campaigns.find(c => c.id === selectedCampaign)?.name}`,
        quantity: 1,
        unit_price: donationAmount,
        total_amount: donationAmount,
        campaign_id: selectedCampaign,
      });

      // For now, redirect to a payment page or show success
      // In production, this would integrate with Cardknox payment form
      toast.success("Thank you! Redirecting to payment...");
      
      // Store invoice ID for payment processing
      sessionStorage.setItem('pending_donation_invoice', invoice.id);
      sessionStorage.setItem('pending_donation_amount', amount);
      
      // You would redirect to a payment page here
      // For now, just show success
      toast.success("Donation created successfully! Payment processing coming soon.");
      
      // Reset form
      setAmount("");
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");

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
                  <SelectContent>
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
                <Label htmlFor="amount">Amount</Label>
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
                      <SelectContent>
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
                      <SelectContent>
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

              {/* Payment Method */}
              <div className="space-y-2 pt-4 border-t">
                <Label>Payment Method</Label>
                <Tabs value={paymentMethod} onValueChange={setPaymentMethod}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="card" className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4" />
                      Credit Card
                    </TabsTrigger>
                    <TabsTrigger value="ach" className="flex items-center gap-2">
                      <Building2 className="h-4 w-4" />
                      ACH
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                size="lg"
                className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
                disabled={submitting || campaigns.length === 0}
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

              {campaigns.length === 0 && (
                <p className="text-center text-muted-foreground text-sm">
                  Online donations are not currently available. Please contact the shul directly.
                </p>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
