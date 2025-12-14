import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Building2, LogOut, Search, Plus, Loader2, FileText, Users, CreditCard, BarChart3, DollarSign, Settings, Banknote, X, BookOpen, Activity } from "lucide-react";
import { toast } from "sonner";
import { CreateInvoiceDialog } from "@/components/invoices/CreateInvoiceDialog";
import { InvoicesTable } from "@/components/invoices/InvoicesTable";
import { DonationsTable } from "@/components/invoices/DonationsTable";
import { LineItemsTable } from "@/components/invoices/LineItemsTable";
import { BulkPaymentDialog } from "@/components/payments/BulkPaymentDialog";
import { SummaryCard } from "@/components/ui/summary-card";

const Invoices = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [donations, setDonations] = useState<any[]>([]);
  const [lineItems, setLineItems] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showBulkPaymentDialog, setShowBulkPaymentDialog] = useState(false);

  useEffect(() => {
    checkAuth();
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate("/auth");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
      navigate("/auth");
      return;
    }

    setUser(session.user);
    await Promise.all([fetchInvoices(), fetchSubscriptions(), fetchPayments(), fetchDonations(), fetchLineItems()]);
    setLoading(false);
  };

  const fetchInvoices = async () => {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select(`
          *,
          people:person_id (
            first_name,
            last_name,
            email,
            phone,
            mobile
          )
        `)
        .order('invoice_date', { ascending: false });

      if (error) throw error;
      setInvoices(data || []);
    } catch (error: any) {
      console.error('Error fetching invoices:', error);
      toast.error('Failed to load invoices');
    }
  };

  const fetchSubscriptions = async () => {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select(`
          *,
          people:person_id (first_name, last_name, email),
          campaign:campaigns (name)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSubscriptions(data || []);
    } catch (error: any) {
      console.error('Error fetching subscriptions:', error);
    }
  };

  const fetchPayments = async () => {
    try {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          people:person_id (first_name, last_name, email)
        `)
        .order('payment_date', { ascending: false })
        .limit(100);

      if (error) throw error;
      setPayments(data || []);
    } catch (error: any) {
      console.error('Error fetching payments:', error);
    }
  };

  const fetchDonations = async () => {
    try {
      // Donations are one-time payments (not linked to subscriptions)
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          people:person_id (first_name, last_name, email),
          campaign:campaign_id (name)
        `)
        .is('legacy_subscription', null)
        .order('payment_date', { ascending: false });

      if (error) throw error;
      setDonations(data || []);
    } catch (error: any) {
      console.error('Error fetching donations:', error);
    }
  };

  const fetchLineItems = async () => {
    try {
      const { data, error } = await supabase
        .from('invoice_items')
        .select(`
          *,
          invoice:invoice_id (
            invoice_number,
            invoice_date,
            people:person_id (first_name, last_name)
          ),
          campaign:campaign_id (name)
        `)
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw error;
      setLineItems(data || []);
    } catch (error: any) {
      console.error('Error fetching line items:', error);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out successfully");
    navigate("/auth");
  };

  const filteredInvoices = invoices.filter(invoice => {
    const query = searchQuery.toLowerCase();
    const person = invoice.people;
    return (
      invoice.invoice_number?.toLowerCase().includes(query) ||
      person?.first_name?.toLowerCase().includes(query) ||
      person?.last_name?.toLowerCase().includes(query) ||
      person?.email?.toLowerCase().includes(query)
    );
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const shulName = user?.user_metadata?.shul_name || "Your Shul";

  // Calculate stats
  const totalPledged = invoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
  const totalPayments = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const totalBalance = invoices.reduce((sum, inv) => sum + (inv.balance_due || 0), 0);

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Header */}
      <header className="border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-gradient-primary flex items-center justify-center">
                <Building2 className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-primary">{shulName}</h1>
                <p className="text-sm text-muted-foreground">Invoicing & Payments</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button 
                variant="outline"
                onClick={() => navigate("/enter-aliyahs")}
              >
                <BookOpen className="h-4 w-4 mr-2" />
                Enter Aliyahs
              </Button>
              <Button 
                variant="outline"
                onClick={() => setShowBulkPaymentDialog(true)}
              >
                <Banknote className="h-4 w-4 mr-2" />
                Record Payment
              </Button>
              <Button 
                className="bg-gradient-primary shadow-elegant hover:shadow-glow transition-all"
                onClick={() => setShowCreateDialog(true)}
              >
                <Plus className="h-4 w-4 mr-2" />
                + Invoice
              </Button>
              <Button variant="outline" onClick={handleSignOut}>
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </Button>
            </div>
          </div>
          
          {/* Navigation Menu */}
          <nav className="flex gap-2 overflow-x-auto">
            <Button variant="ghost" onClick={() => navigate("/dashboard")}>
              Dashboard
            </Button>
            <Button variant="ghost" onClick={() => navigate("/members")}>
              <Users className="h-4 w-4 mr-2" />
              Members
            </Button>
            <Button variant="ghost" onClick={() => navigate("/invoices")} className="font-semibold">
              <CreditCard className="h-4 w-4 mr-2" />
              Invoices
            </Button>
            <Button variant="ghost" onClick={() => navigate("/campaigns")}>
              <DollarSign className="h-4 w-4 mr-2" />
              Campaigns
            </Button>
            <Button variant="ghost" onClick={() => navigate("/activity-log")}>
              <Activity className="h-4 w-4 mr-2" />
              Activity Log
            </Button>
            <Button variant="ghost" onClick={() => navigate("/reports")}>
              <BarChart3 className="h-4 w-4 mr-2" />
              Reports
            </Button>
            <Button variant="ghost" onClick={() => navigate("/settings")}>
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-6">
        <div className="animate-fade-in">
          {/* Page Title */}
          <h2 className="text-3xl font-bold mb-6 text-primary">Invoices & Donations</h2>

          {/* Tabs */}
          <Tabs defaultValue="invoices" className="w-full">
            <TabsList className="mb-6 bg-transparent border-b rounded-none w-full justify-start h-auto p-0">
              <TabsTrigger 
                value="invoices" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                INVOICES
              </TabsTrigger>
              <TabsTrigger 
                value="donations" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                DONATIONS
              </TabsTrigger>
              <TabsTrigger 
                value="subscriptions" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                SUBSCRIPTIONS
              </TabsTrigger>
              <TabsTrigger 
                value="line-items" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                LINE ITEMS
              </TabsTrigger>
            </TabsList>

            <TabsContent value="invoices" className="mt-0">
              {/* Stats Cards */}
              <div className="grid md:grid-cols-3 gap-4 mb-6">
                <SummaryCard 
                  value={`$${totalPledged.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
                  label="Total Pledged"
                  variant="primary"
                />
                <SummaryCard 
                  value={`$${totalPayments.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
                  label="Total Invoice Payments"
                  variant="success"
                />
                <SummaryCard 
                  value={`$${totalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
                  label="Balance"
                  variant="warning"
                />
              </div>

              {/* Search */}
              <div className="flex items-center gap-4 mb-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search invoices..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                  {searchQuery && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="absolute right-1 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
                      onClick={() => setSearchQuery('')}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Invoices Table */}
              {filteredInvoices.length > 0 ? (
                <InvoicesTable invoices={filteredInvoices} onInvoiceUpdated={fetchInvoices} />
              ) : (
                <Card className="shadow-elegant">
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="text-lg font-semibold mb-2">
                      {searchQuery ? "No invoices found" : "No invoices yet"}
                    </h3>
                    <p className="text-muted-foreground text-center mb-4">
                      {searchQuery 
                        ? "Try adjusting your search criteria" 
                        : "Get started by creating your first invoice"}
                    </p>
                    {!searchQuery && (
                      <Button onClick={() => setShowCreateDialog(true)}>
                        <Plus className="h-4 w-4 mr-2" />
                        Create Your First Invoice
                      </Button>
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="donations" className="mt-0">
              <DonationsTable donations={donations} />
            </TabsContent>

            <TabsContent value="subscriptions" className="mt-0">
              <Card className="shadow-elegant">
                <CardContent className="py-6">
                  {subscriptions.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b">
                            <th className="text-left py-3 px-4">Member</th>
                            <th className="text-left py-3 px-4">Campaign</th>
                            <th className="text-left py-3 px-4">Amount</th>
                            <th className="text-left py-3 px-4">Frequency</th>
                            <th className="text-left py-3 px-4">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {subscriptions.slice(0, 20).map((sub) => (
                            <tr key={sub.id} className="border-b hover:bg-muted/50">
                              <td className="py-3 px-4">
                                {sub.people?.first_name} {sub.people?.last_name}
                              </td>
                              <td className="py-3 px-4">{sub.campaign?.name || sub.subscription_name}</td>
                              <td className="py-3 px-4">${Number(sub.amount).toFixed(2)}</td>
                              <td className="py-3 px-4 capitalize">{sub.frequency}</td>
                              <td className="py-3 px-4">
                                <span className={`px-2 py-1 rounded text-xs ${
                                  sub.status === 'active' ? 'bg-green-100 text-green-800' :
                                  sub.status === 'paused' ? 'bg-yellow-100 text-yellow-800' :
                                  'bg-gray-100 text-gray-800'
                                }`}>
                                  {sub.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      No subscriptions found
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="line-items" className="mt-0">
              <LineItemsTable lineItems={lineItems} />
            </TabsContent>
          </Tabs>
        </div>
      </main>

      <CreateInvoiceDialog 
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onInvoiceCreated={fetchInvoices}
      />

      <BulkPaymentDialog
        open={showBulkPaymentDialog}
        onOpenChange={setShowBulkPaymentDialog}
        onPaymentRecorded={fetchInvoices}
      />
    </div>
  );
};

export default Invoices;
