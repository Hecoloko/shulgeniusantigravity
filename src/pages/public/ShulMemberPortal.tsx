import { useState, useEffect } from "react";
import { useOutletContext, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, FileText, CreditCard, DollarSign, User, LogOut, Wallet, Settings } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface ShulContext {
  shul: {
    id: string;
    name: string;
    slug: string;
  };
}

export default function ShulMemberPortal() {
  const { shul } = useOutletContext<ShulContext>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [member, setMember] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);

  useEffect(() => {
    if (!shul?.id || !shul?.slug) return;

    checkAuthAndFetchData();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        navigate(`/s/${shul.slug}/login`);
      }
    });

    return () => subscription.unsubscribe();
  }, [shul?.id, shul?.slug]);

  const checkAuthAndFetchData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        navigate(`/s/${shul.slug}/login`);
        return;
      }

      setUser(session.user);

      // Check user roles - admins are automatically members
      const { data: rolesData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', session.user.id)
        .eq('shul_id', shul.id);

      const userRoles = rolesData?.map(r => r.role) || [];
      const hasAdminRole = userRoles.includes('shul_admin') || userRoles.includes('super_admin') || userRoles.includes('platform_admin');
      setIsAdmin(hasAdminRole);

      // First try to find person via user record (for admins created via signup)
      const { data: userData } = await supabase
        .from('users')
        .select('person_id')
        .eq('id', session.user.id)
        .single();

      let personData = null;

      if (userData?.person_id) {
        // User has a linked person record
        const { data } = await supabase
          .from('people')
          .select('*')
          .eq('id', userData.person_id)
          .single();

        // CRITICAL FIX: Ensure the person record belongs to THIS shul
        if (data && data.shul_id === shul.id) {
          personData = data;
        }
      }

      // Fallback: find by email (for legacy members)
      if (!personData) {
        const { data } = await supabase
          .from('people')
          .select('*')
          .eq('shul_id', shul.id)
          .eq('email', session.user.email?.toLowerCase())
          .maybeSingle();
        personData = data;
      }

      // If still no person but user has admin role, they're valid (show admin dashboard option)
      if (!personData && !hasAdminRole) {
        // Don't show error immediately, as they might just be a newly registered user without a person record yet
        // toast.error("Member record not found for your account");
        setLoading(false);
        return;
      }

      setMember(personData);

      // Only fetch financial data if we have a person record
      if (personData) {
        // Fetch member's invoices
        const { data: invoicesData } = await supabase
          .from('invoices')
          .select('*, invoice_items(*)')
          .eq('person_id', personData.id)
          .eq('shul_id', shul.id) // Security: Ensure shul isolation
          .order('invoice_date', { ascending: false })
          .limit(50);

        setInvoices(invoicesData || []);

        // Fetch member's payments
        const { data: paymentsData } = await supabase
          .from('payments')
          .select('*')
          .eq('person_id', personData.id)
          .eq('shul_id', shul.id) // Security: Ensure shul isolation
          .order('payment_date', { ascending: false })
          .limit(50);

        setPayments(paymentsData || []);

        // Fetch member's subscriptions
        const { data: subscriptionsData } = await supabase
          .from('subscriptions')
          .select('*, campaigns(name)')
          .eq('person_id', personData.id)
          .eq('shul_id', shul.id) // Security: Ensure shul isolation
          .order('created_at', { ascending: false });

        setSubscriptions(subscriptionsData || []);

        // Fetch member's payment methods (Legacy)
        const { data: legacyPaymentMethodsData } = await supabase
          .from('payment_methods')
          .select('*, processor:processor_accounts(account_name)')
          .eq('person_id', personData.id)
          .order('is_default', { ascending: false });

        // Fetch Sola payment methods (New)
        const { data: solaPaymentMethodsData } = await supabase
          .from('sola_payment_methods')
          .select('*')
          .eq('person_id', personData.id)
          .eq('status', 'active')
          .order('is_default', { ascending: false });

        // Merge and deduplicate (though they should be distinct tables)
        const combinedMethods = [
          ...(solaPaymentMethodsData || []).map(m => ({
            ...m,
            // Map Sola fields to UI expectations if needed
            // Sola has: label, brand, last4, exp_month, exp_year, is_default
            // UI expects: label, brand, last4, exp_month, exp_year, is_default
            source: 'sola'
          })),
          ...(legacyPaymentMethodsData || []).map(m => ({ ...m, source: 'legacy' }))
        ].sort((a, b) => (Number(b.is_default) - Number(a.is_default)));

        setPaymentMethods(combinedMethods);
      }

    } catch (error) {
      console.error('Error fetching member data:', error);
      toast.error("Failed to load your information");
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate(`/s/${shul.slug}`);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid': return 'bg-green-100 text-green-800';
      case 'partial': return 'bg-yellow-100 text-yellow-800';
      case 'sent': return 'bg-blue-100 text-blue-800';
      case 'overdue': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Admin without member record - show admin dashboard option
  if (!member && isAdmin) {
    return (
      <div className="container mx-auto px-4 py-12 text-center">
        <h1 className="text-2xl font-bold mb-4">Welcome, Administrator!</h1>
        <p className="text-muted-foreground mb-6">
          You have admin access to {shul.name}. Access the admin dashboard to manage the shul.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Button onClick={() => navigate('/dashboard')}>
            <Settings className="h-4 w-4 mr-2" />
            Admin Dashboard
          </Button>
          <Button onClick={handleSignOut} variant="outline">
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </div>
    );
  }

  if (!member) {
    return (
      <div className="container mx-auto px-4 py-12 text-center max-w-md">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-border/50">
          <div className="h-16 w-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <User className="h-8 w-8" />
          </div>
          <h1 className="text-xl font-bold mb-3 text-foreground">Membership Pending</h1>
          <p className="text-muted-foreground mb-8 leading-relaxed">
            Your account has been created but isn't linked to a member profile yet.
            If you recently joined, please wait for admin approval.
            <br /><br />
            Need help? Contact the office at <span className="font-semibold text-foreground">{shul.phone || shul.email || "the main office"}</span>.
          </p>
          <Button onClick={handleSignOut} variant="outline" className="w-full">
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 pt-20">
      {/* Header - simplified, no duplicate buttons */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-foreground">Welcome, {member.first_name}!</h1>
        <p className="text-sm text-muted-foreground">Manage your account at {shul.name}</p>
      </div>

      {/* Balance Summary - tighter, lighter cards */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-card/50 border border-border/50 rounded-lg p-4">
          <p className="text-xs text-muted-foreground mb-1">Current Balance</p>
          <p className={`text-xl font-semibold ${(member.balance || 0) > 0 ? 'text-destructive' : (member.balance || 0) < 0 ? 'text-green-500' : 'text-foreground'}`}>
            ${Math.abs(member.balance || 0).toFixed(2)}
            {(member.balance || 0) < 0 && <span className="text-xs font-normal ml-1">(Credit)</span>}
          </p>
        </div>

        <div className="bg-card/50 border border-border/50 rounded-lg p-4">
          <p className="text-xs text-muted-foreground mb-1">Open Invoices</p>
          <p className="text-xl font-semibold text-foreground">
            {invoices.filter(i => i.status !== 'paid' && i.status !== 'cancelled').length}
          </p>
        </div>

        <div className="bg-card/50 border border-border/50 rounded-lg p-4">
          <p className="text-xs text-muted-foreground mb-1">Active Subscriptions</p>
          <p className="text-xl font-semibold text-foreground">
            {subscriptions.filter(s => s.status === 'active').length}
          </p>
        </div>
      </div>

      {/* Tabs - tighter styling */}
      <Tabs defaultValue="invoices" className="space-y-4">
        <TabsList className="h-9 p-1 bg-secondary/50">
          <TabsTrigger value="invoices" className="text-xs px-3 h-7 data-[state=active]:bg-background">
            <FileText className="h-3.5 w-3.5 mr-1.5" />
            Invoices
          </TabsTrigger>
          <TabsTrigger value="payments" className="text-xs px-3 h-7 data-[state=active]:bg-background">
            <CreditCard className="h-3.5 w-3.5 mr-1.5" />
            Payments
          </TabsTrigger>
          <TabsTrigger value="subscriptions" className="text-xs px-3 h-7 data-[state=active]:bg-background">
            <DollarSign className="h-3.5 w-3.5 mr-1.5" />
            Plans
          </TabsTrigger>
          <TabsTrigger value="cards" className="text-xs px-3 h-7 data-[state=active]:bg-background">
            <Wallet className="h-3.5 w-3.5 mr-1.5" />
            Cards
          </TabsTrigger>
          <TabsTrigger value="profile" className="text-xs px-3 h-7 data-[state=active]:bg-background">
            <User className="h-3.5 w-3.5 mr-1.5" />
            Profile
          </TabsTrigger>
        </TabsList>

        {/* Invoices Tab */}
        <TabsContent value="invoices">
          <div className="bg-card/30 border border-border/50 rounded-lg">
            <div className="p-4 border-b border-border/50">
              <h3 className="font-medium text-sm">My Invoices</h3>
              <p className="text-xs text-muted-foreground">View and pay your invoices</p>
            </div>
            <div className="p-4">
              {invoices.length === 0 ? (
                <p className="text-center text-muted-foreground py-6 text-sm">No invoices found</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border/50">
                        <TableHead className="text-xs">Invoice #</TableHead>
                        <TableHead className="text-xs">Date</TableHead>
                        <TableHead className="text-xs">Amount</TableHead>
                        <TableHead className="text-xs">Balance</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoices.map((invoice) => (
                        <TableRow key={invoice.id} className="border-border/30">
                          <TableCell className="font-medium text-sm py-2">{invoice.invoice_number}</TableCell>
                          <TableCell className="text-sm py-2">{format(new Date(invoice.invoice_date), 'MMM d, yyyy')}</TableCell>
                          <TableCell className="text-sm py-2">${(invoice.total_amount || 0).toFixed(2)}</TableCell>
                          <TableCell className="text-sm py-2">${(invoice.balance_due || 0).toFixed(2)}</TableCell>
                          <TableCell className="py-2">
                            <Badge variant="outline" className={`text-xs ${getStatusColor(invoice.status || 'draft')}`}>
                              {invoice.status || 'draft'}
                            </Badge>
                          </TableCell>
                          <TableCell className="py-2">
                            {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (invoice.balance_due || 0) > 0 && (
                              <Link to={`/s/${shul.slug}/pay/${invoice.id}`}>
                                <Button size="sm" variant="outline" className="h-7 text-xs">
                                  Pay Now
                                </Button>
                              </Link>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Payments Tab */}
        <TabsContent value="payments">
          <div className="bg-card/30 border border-border/50 rounded-lg">
            <div className="p-4 border-b border-border/50">
              <h3 className="font-medium text-sm">My Payments</h3>
              <p className="text-xs text-muted-foreground">View your payment history</p>
            </div>
            <div className="p-4">
              {payments.length === 0 ? (
                <p className="text-center text-muted-foreground py-6 text-sm">No payments found</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border/50">
                        <TableHead className="text-xs">Date</TableHead>
                        <TableHead className="text-xs">Amount</TableHead>
                        <TableHead className="text-xs">Method</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs">Reference</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payments.map((payment) => (
                        <TableRow key={payment.id} className="border-border/30">
                          <TableCell className="text-sm py-2">{format(new Date(payment.payment_date), 'MMM d, yyyy')}</TableCell>
                          <TableCell className="font-medium text-sm py-2">${(payment.amount || 0).toFixed(2)}</TableCell>
                          <TableCell className="text-sm py-2">{payment.payment_method || 'N/A'}</TableCell>
                          <TableCell className="py-2">
                            <Badge variant="outline" className={`text-xs ${payment.status === 'completed' ? 'border-green-500/50 text-green-500' : ''}`}>
                              {payment.status || 'pending'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground py-2">
                            {payment.reference_number || payment.processor_transaction_id || '-'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Subscriptions Tab */}
        <TabsContent value="subscriptions">
          <div className="bg-card/30 border border-border/50 rounded-lg">
            <div className="p-4 border-b border-border/50">
              <h3 className="font-medium text-sm">My Payment Plans</h3>
              <p className="text-xs text-muted-foreground">Your recurring subscriptions and payment plans</p>
            </div>
            <div className="p-4">
              {subscriptions.length === 0 ? (
                <p className="text-center text-muted-foreground py-6 text-sm">No active payment plans</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border/50">
                        <TableHead className="text-xs">Plan</TableHead>
                        <TableHead className="text-xs">Amount</TableHead>
                        <TableHead className="text-xs">Frequency</TableHead>
                        <TableHead className="text-xs">Next Billing</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {subscriptions.map((sub) => (
                        <TableRow key={sub.id} className="border-border/30">
                          <TableCell className="font-medium text-sm py-2">{sub.subscription_name}</TableCell>
                          <TableCell className="text-sm py-2">${(sub.amount || 0).toFixed(2)}</TableCell>
                          <TableCell className="capitalize text-sm py-2">{sub.frequency}</TableCell>
                          <TableCell className="text-sm py-2">
                            {sub.next_billing_date
                              ? format(new Date(sub.next_billing_date), 'MMM d, yyyy')
                              : '-'}
                          </TableCell>
                          <TableCell className="py-2">
                            <Badge variant="outline" className={`text-xs ${sub.status === 'active' ? 'border-green-500/50 text-green-500' : ''}`}>
                              {sub.status || 'active'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Cards Tab */}
        <TabsContent value="cards">
          <div className="bg-card/30 border border-border/50 rounded-lg">
            <div className="p-4 border-b border-border/50">
              <h3 className="font-medium text-sm">My Saved Cards</h3>
              <p className="text-xs text-muted-foreground">Payment methods saved for recurring billing</p>
            </div>
            <div className="p-4">
              {paymentMethods.length === 0 ? (
                <p className="text-center text-muted-foreground py-6 text-sm">No saved payment methods</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border/50">
                        <TableHead className="text-xs">Card</TableHead>
                        <TableHead className="text-xs">Last 4</TableHead>
                        <TableHead className="text-xs">Expires</TableHead>
                        <TableHead className="text-xs">Default</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentMethods.map((method) => (
                        <TableRow key={method.id} className="border-border/30">
                          <TableCell className="font-medium capitalize text-sm py-2">
                            {method.label && method.label.trim() !== '' ? method.label : (method.brand || 'Card')}
                          </TableCell>
                          <TableCell className="font-mono text-sm py-2">•••• {method.last4}</TableCell>
                          <TableCell className="text-sm py-2">
                            {method.exp_month && method.exp_year
                              ? `${method.exp_month.toString().padStart(2, '0')}/${method.exp_year}`
                              : '-'}
                          </TableCell>
                          <TableCell className="py-2">
                            {method.is_default && (
                              <Badge variant="outline" className="text-xs border-primary/50 text-primary">Default</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Profile Tab */}
        <TabsContent value="profile">
          <div className="bg-card/30 border border-border/50 rounded-lg">
            <div className="p-4 border-b border-border/50">
              <h3 className="font-medium text-sm">My Profile</h3>
              <p className="text-xs text-muted-foreground">Your account information (contact the shul to update)</p>
            </div>
            <div className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground mb-0.5">Name</p>
                  <p className="text-sm font-medium">{member.first_name} {member.last_name}</p>
                </div>
                {member.hebrew_name && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">Hebrew Name</p>
                    <p className="text-sm font-medium">{member.hebrew_name}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground mb-0.5">Email</p>
                  <p className="text-sm font-medium">{member.email || 'Not provided'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-0.5">Phone</p>
                  <p className="text-sm font-medium">{member.mobile || member.phone || 'Not provided'}</p>
                </div>
                {(member.address || member.city) && (
                  <div className="md:col-span-2">
                    <p className="text-xs text-muted-foreground mb-0.5">Address</p>
                    <p className="text-sm font-medium">
                      {[member.address, member.address_line_2, member.city, member.state, member.zip]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div >
  );
}
