import { useState, useEffect } from "react";
import { useOutletContext, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
      const hasAdminRole = userRoles.includes('shul_admin') || userRoles.includes('super_admin');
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
        personData = data;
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
        toast.error("Member record not found for your account");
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
          .order('invoice_date', { ascending: false })
          .limit(50);
        
        setInvoices(invoicesData || []);

        // Fetch member's payments
        const { data: paymentsData } = await supabase
          .from('payments')
          .select('*')
          .eq('person_id', personData.id)
          .order('payment_date', { ascending: false })
          .limit(50);
        
        setPayments(paymentsData || []);

        // Fetch member's subscriptions
        const { data: subscriptionsData } = await supabase
          .from('subscriptions')
          .select('*, campaigns(name)')
          .eq('person_id', personData.id)
          .order('created_at', { ascending: false });
        
        setSubscriptions(subscriptionsData || []);

        // Fetch member's payment methods
        const { data: paymentMethodsData } = await supabase
          .from('payment_methods')
          .select('*, processor:processor_accounts(account_name)')
          .eq('person_id', personData.id)
          .order('is_default', { ascending: false });
        
        setPaymentMethods(paymentMethodsData || []);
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
      <div className="container mx-auto px-4 py-12 text-center">
        <h1 className="text-2xl font-bold mb-4">Account Not Linked</h1>
        <p className="text-muted-foreground mb-6">
          Your account is not linked to a member record at {shul.name}. 
          Please contact the shul office for assistance.
        </p>
        <Button onClick={handleSignOut} variant="outline">
          <LogOut className="h-4 w-4 mr-2" />
          Sign Out
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold">Welcome, {member.first_name}!</h1>
          <p className="text-muted-foreground">Manage your account at {shul.name}</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <Button onClick={() => navigate('/dashboard')} variant="default">
              <Settings className="h-4 w-4 mr-2" />
              Admin Dashboard
            </Button>
          )}
          <Button onClick={handleSignOut} variant="outline">
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </div>

      {/* Balance Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card className="border-l-4 border-l-primary">
          <CardHeader className="pb-2">
            <CardDescription>Current Balance</CardDescription>
            <CardTitle className={`text-3xl ${(member.balance || 0) > 0 ? 'text-red-600' : (member.balance || 0) < 0 ? 'text-green-600' : ''}`}>
              ${Math.abs(member.balance || 0).toFixed(2)}
              {(member.balance || 0) < 0 && <span className="text-sm font-normal ml-1">(Credit)</span>}
            </CardTitle>
          </CardHeader>
        </Card>
        
        <Card className="border-l-4 border-l-blue-500">
          <CardHeader className="pb-2">
            <CardDescription>Open Invoices</CardDescription>
            <CardTitle className="text-3xl">
              {invoices.filter(i => i.status !== 'paid' && i.status !== 'cancelled').length}
            </CardTitle>
          </CardHeader>
        </Card>
        
        <Card className="border-l-4 border-l-green-500">
          <CardHeader className="pb-2">
            <CardDescription>Active Subscriptions</CardDescription>
            <CardTitle className="text-3xl">
              {subscriptions.filter(s => s.status === 'active').length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Tabs for different sections */}
      <Tabs defaultValue="invoices" className="space-y-6">
        <TabsList className="grid w-full grid-cols-5 max-w-lg">
          <TabsTrigger value="invoices" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            <span className="hidden sm:inline">Invoices</span>
          </TabsTrigger>
          <TabsTrigger value="payments" className="flex items-center gap-2">
            <CreditCard className="h-4 w-4" />
            <span className="hidden sm:inline">Payments</span>
          </TabsTrigger>
          <TabsTrigger value="subscriptions" className="flex items-center gap-2">
            <DollarSign className="h-4 w-4" />
            <span className="hidden sm:inline">Plans</span>
          </TabsTrigger>
          <TabsTrigger value="cards" className="flex items-center gap-2">
            <Wallet className="h-4 w-4" />
            <span className="hidden sm:inline">Cards</span>
          </TabsTrigger>
          <TabsTrigger value="profile" className="flex items-center gap-2">
            <User className="h-4 w-4" />
            <span className="hidden sm:inline">Profile</span>
          </TabsTrigger>
        </TabsList>

        {/* Invoices Tab */}
        <TabsContent value="invoices">
          <Card>
            <CardHeader>
              <CardTitle>My Invoices</CardTitle>
              <CardDescription>View and pay your invoices</CardDescription>
            </CardHeader>
            <CardContent>
              {invoices.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No invoices found</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Balance</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoices.map((invoice) => (
                        <TableRow key={invoice.id}>
                          <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                          <TableCell>{format(new Date(invoice.invoice_date), 'MMM d, yyyy')}</TableCell>
                          <TableCell>${(invoice.total_amount || 0).toFixed(2)}</TableCell>
                          <TableCell>${(invoice.balance_due || 0).toFixed(2)}</TableCell>
                          <TableCell>
                            <Badge className={getStatusColor(invoice.status || 'draft')}>
                              {invoice.status || 'draft'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (invoice.balance_due || 0) > 0 && (
                              <Link to={`/s/${shul.slug}/pay/${invoice.id}`}>
                                <Button size="sm" variant="outline">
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
            </CardContent>
          </Card>
        </TabsContent>

        {/* Payments Tab */}
        <TabsContent value="payments">
          <Card>
            <CardHeader>
              <CardTitle>My Payments</CardTitle>
              <CardDescription>View your payment history</CardDescription>
            </CardHeader>
            <CardContent>
              {payments.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No payments found</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Reference</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payments.map((payment) => (
                        <TableRow key={payment.id}>
                          <TableCell>{format(new Date(payment.payment_date), 'MMM d, yyyy')}</TableCell>
                          <TableCell className="font-medium">${(payment.amount || 0).toFixed(2)}</TableCell>
                          <TableCell>{payment.payment_method || 'N/A'}</TableCell>
                          <TableCell>
                            <Badge variant={payment.status === 'completed' ? 'default' : 'secondary'}>
                              {payment.status || 'pending'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {payment.reference_number || payment.processor_transaction_id || '-'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Subscriptions Tab */}
        <TabsContent value="subscriptions">
          <Card>
            <CardHeader>
              <CardTitle>My Payment Plans</CardTitle>
              <CardDescription>View your recurring subscriptions and payment plans</CardDescription>
            </CardHeader>
            <CardContent>
              {subscriptions.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No active payment plans</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Plan</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Frequency</TableHead>
                        <TableHead>Next Billing</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {subscriptions.map((sub) => (
                        <TableRow key={sub.id}>
                          <TableCell className="font-medium">{sub.subscription_name}</TableCell>
                          <TableCell>${(sub.amount || 0).toFixed(2)}</TableCell>
                          <TableCell className="capitalize">{sub.frequency}</TableCell>
                          <TableCell>
                            {sub.next_billing_date 
                              ? format(new Date(sub.next_billing_date), 'MMM d, yyyy')
                              : '-'}
                          </TableCell>
                          <TableCell>
                            <Badge variant={sub.status === 'active' ? 'default' : 'secondary'}>
                              {sub.status || 'active'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Cards Tab */}
        <TabsContent value="cards">
          <Card>
            <CardHeader>
              <CardTitle>My Saved Cards</CardTitle>
              <CardDescription>Payment methods saved for recurring billing</CardDescription>
            </CardHeader>
            <CardContent>
              {paymentMethods.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No saved payment methods</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Card</TableHead>
                        <TableHead>Last 4</TableHead>
                        <TableHead>Expires</TableHead>
                        <TableHead>Default</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentMethods.map((method) => (
                        <TableRow key={method.id}>
                          <TableCell className="font-medium capitalize">{method.brand || 'Card'}</TableCell>
                          <TableCell className="font-mono">•••• {method.last4}</TableCell>
                          <TableCell>
                            {method.exp_month && method.exp_year
                              ? `${method.exp_month.toString().padStart(2, '0')}/${method.exp_year}`
                              : '-'}
                          </TableCell>
                          <TableCell>
                            {method.is_default && (
                              <Badge variant="default">Default</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Profile Tab */}
        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>My Profile</CardTitle>
              <CardDescription>Your account information (contact the shul to update)</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="font-medium text-sm text-muted-foreground mb-1">Name</h3>
                  <p className="text-lg">{member.first_name} {member.last_name}</p>
                </div>
                {member.hebrew_name && (
                  <div>
                    <h3 className="font-medium text-sm text-muted-foreground mb-1">Hebrew Name</h3>
                    <p className="text-lg">{member.hebrew_name}</p>
                  </div>
                )}
                <div>
                  <h3 className="font-medium text-sm text-muted-foreground mb-1">Email</h3>
                  <p className="text-lg">{member.email || 'Not provided'}</p>
                </div>
                <div>
                  <h3 className="font-medium text-sm text-muted-foreground mb-1">Phone</h3>
                  <p className="text-lg">{member.mobile || member.phone || 'Not provided'}</p>
                </div>
                {(member.address || member.city) && (
                  <div className="md:col-span-2">
                    <h3 className="font-medium text-sm text-muted-foreground mb-1">Address</h3>
                    <p className="text-lg">
                      {[member.address, member.address_line_2, member.city, member.state, member.zip]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
