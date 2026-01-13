import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogOut, Search, Plus, Loader2, FileText, Banknote, X, BookOpen } from "lucide-react";
import { toast } from "sonner";
import { CreateInvoiceDialog } from "@/components/invoices/CreateInvoiceDialog";
import { InvoicesTable } from "@/components/invoices/InvoicesTable";
import { DonationsTable } from "@/components/invoices/DonationsTable";
import { LineItemsTable } from "@/components/invoices/LineItemsTable";
import { BulkPaymentDialog } from "@/components/payments/BulkPaymentDialog";
import { SummaryCard } from "@/components/ui/summary-card";
import { useShulContext } from "@/contexts/ShulContext";

const Invoices = () => {
  const navigate = useNavigate();
  const { activeShulId } = useShulContext();
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [donations, setDonations] = useState<any[]>([]);
  const [lineItems, setLineItems] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showBulkPaymentDialog, setShowBulkPaymentDialog] = useState(false);

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: 'invoice_date',
    direction: 'desc'
  });

  useEffect(() => {
    if (activeShulId) {
      fetchAllRequests();
    }
  }, [activeShulId, sortConfig]);

  const fetchAllRequests = async () => {
    setLoading(true);
    await Promise.all([fetchInvoices(), fetchSubscriptions(), fetchPayments(), fetchDonations(), fetchLineItems()]);
    refetchStats();
    setLoading(false);
  };

  const fetchInvoices = async () => {
    try {
      let query = supabase
        .from('invoices')
        .select(`
          *,
          people:person_id (
            first_name,
            last_name,
            legacy_name,
            member_number,
            email,
            phone,
            mobile
          )
        `)
        .eq('shul_id', activeShulId);

      if (sortConfig.key === 'name') {
        // Sort by person's last name
        query = query.order('last_name', { foreignTable: 'people', ascending: sortConfig.direction === 'asc' });
      } else {
        query = query.order(sortConfig.key, { ascending: sortConfig.direction === 'asc' });
      }

      const { data, error } = await query;

      if (error) throw error;
      setInvoices(data || []);
    } catch (error: any) {
      console.error('Error fetching invoices:', error);
      toast.error('Failed to load invoices');
    }
  };

  const fetchSubscriptions = async () => {
    try {
      // Fetch Legacy/Stripe Subscriptions
      const { data: legacySubs, error: legacyError } = await supabase
        .from('subscriptions')
        .select(`
          *,
          people:person_id (first_name, last_name, email),
          campaign:campaigns (name)
        `)
        .eq('shul_id', activeShulId)
        .order('created_at', { ascending: false });

      if (legacyError) throw legacyError;

      // Fetch Sola Schedules
      const { data: solaSubs, error: solaError } = await supabase
        .from('sola_schedules')
        .select(`
          *,
          people:person_id (first_name, last_name, email)
        `)
        .eq('shul_id', activeShulId)
        .order('created_at', { ascending: false });

      if (solaError) throw solaError;

      // Map Sola to common format
      const formattedSola = (solaSubs || []).map(sub => ({
        id: sub.id,
        people: sub.people,
        campaign: null,
        subscription_name: sub.description || "Sola Recurring",
        amount: sub.amount,
        frequency: sub.interval_type,
        status: sub.status,
        created_at: sub.created_at,
        source: 'sola'
      }));

      // Merge and Sort
      const allSubs = [...(legacySubs || []), ...formattedSola].sort((a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      setSubscriptions(allSubs);
    } catch (error: any) {
      console.error('Error fetching subscriptions:', error);
      toast.error('Failed to load subscriptions');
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
        .eq('shul_id', activeShulId)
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
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          people:person_id (first_name, last_name, email),
          campaign:campaign_id (name)
        `)
        .is('legacy_subscription', null)
        .eq('shul_id', activeShulId)
        .order('payment_date', { ascending: false });

      if (error) throw error;
      setDonations(data || []);
    } catch (error: any) {
      console.error('Error fetching donations:', error);
    }
  };

  // Fetch overall stats via RPC for accuracy (avoids 100 limit)
  const { data: stats, refetch: refetchStats } = useQuery({
    queryKey: ['shul-financial-stats', activeShulId],
    queryFn: async () => {
      if (!activeShulId) return null;
      const { data, error } = await supabase.rpc('get_shul_stats', { p_shul_id: activeShulId });
      if (error) throw error;
      return data as any;
    },
    enabled: !!activeShulId
  });

  const refreshAll = () => {
    fetchInvoices();
    fetchSubscriptions();
    fetchPayments();
    fetchDonations();
    fetchLineItems();
    refetchStats(); // Refresh the stats request
  };

  const fetchLineItems = async () => {
    try {
      const { data, error } = await supabase
        .from('invoice_items')
        .select(`
          *,
          invoice:invoices!inner (
            shul_id,
            invoice_number,
            invoice_date,
            people:person_id (first_name, last_name)
          ),
          campaign:campaigns (name)
        `)
        .eq('invoice.shul_id', activeShulId)
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw error;
      setLineItems(data || []);
    } catch (error: any) {
      console.error('Error fetching line items:', error);
    }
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
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const totalPledged = stats?.total_pledged || 0;
  const totalPayments = stats?.total_collected || 0;
  const totalBalance = stats?.total_outstanding || 0;

  return (
    <div className="">
      {/* Header */}


      {/* Main Content */}
      <div className="">
        <div className="">
          {/* Page Title */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <h2 className="text-3xl font-bold text-primary">Invoices & Donations</h2>
            <div className="flex flex-wrap items-center gap-2">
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
            </div>
          </div>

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
                <InvoicesTable
                  invoices={filteredInvoices}
                  onInvoiceUpdated={refreshAll}
                  sortConfig={sortConfig}
                  onSortChange={setSortConfig}
                />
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
                                <span className={`px-2 py-1 rounded text-xs ${sub.status === 'active' ? 'bg-green-100 text-green-800' :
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
      </div>

      <CreateInvoiceDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onInvoiceCreated={refreshAll}
      />

      <BulkPaymentDialog
        open={showBulkPaymentDialog}
        onOpenChange={setShowBulkPaymentDialog}
        onPaymentRecorded={refreshAll}
      />
    </div>
  );
};

export default Invoices;
