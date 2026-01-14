import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, LogOut, Loader2, ArrowLeft, Mail, Phone, MapPin, DollarSign, FileText, CreditCard, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MemberProfileTab } from "@/components/members/detail/MemberProfileTab";
import { MemberInvoicesTab } from "@/components/members/detail/MemberInvoicesTab";
import { MemberPaymentsTab } from "@/components/members/detail/MemberPaymentsTab";
import { MemberFamilyTab } from "@/components/members/detail/MemberFamilyTab";
import { MemberSubscriptionsTab } from "@/components/members/detail/MemberSubscriptionsTab";
import { MemberPaymentMethodsTab } from "@/components/members/detail/MemberPaymentMethodsTab";
import { BulkPaymentDialog } from "@/components/payments/BulkPaymentDialog";

interface FinancialSummary {
  totalInvoiced: number;
  totalPaid: number;
  outstandingBalance: number;
}

const MemberDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [member, setMember] = useState<any>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [financialSummary, setFinancialSummary] = useState<FinancialSummary>({
    totalInvoiced: 0,
    totalPaid: 0,
    outstandingBalance: 0,
  });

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
    await fetchMember();
    setLoading(false);
  };

  const fetchMember = async () => {
    if (!id) return;

    try {
      // Fetch member, invoices, and payments in parallel
      const [memberRes, invoicesRes, paymentsRes] = await Promise.all([
        supabase.from('people').select('*').eq('id', id).single(),
        supabase.from('invoices').select('total_amount, amount_paid, balance_due').eq('person_id', id),
        supabase.from('payments').select('amount, status').eq('person_id', id).eq('status', 'completed'),
      ]);

      if (memberRes.error) throw memberRes.error;
      setMember(memberRes.data);

      // Calculate financial summary
      const totalInvoiced = (invoicesRes.data || []).reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
      const totalPaid = (paymentsRes.data || []).reduce((sum, pay) => sum + (pay.amount || 0), 0);
      const outstandingBalance = (invoicesRes.data || []).reduce((sum, inv) => sum + (inv.balance_due || 0), 0);

      setFinancialSummary({
        totalInvoiced,
        totalPaid,
        outstandingBalance,
      });
    } catch (error: any) {
      console.error('Error fetching member:', error);
      toast.error('Failed to load member details');
      navigate('/members');
    }
  };

  useEffect(() => {
    if (!id) return;

    console.log('Setting up realtime subscription for member:', id);
    const channel = supabase
      .channel('member-detail-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'invoices',
          filter: `person_id=eq.${id}`,
        },
        (payload) => {
          console.log('Realtime invoice update:', payload);
          fetchMember();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'payments',
          filter: `person_id=eq.${id}`,
        },
        (payload) => {
          console.log('Realtime payment update:', payload);
          fetchMember();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out successfully");
    navigate("/auth");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!member) {
    return null;
  }

  const shulName = user?.user_metadata?.shul_name || "Your Shul";

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Header */}
      <header className="border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-gradient-primary flex items-center justify-center">
              <Building2 className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-primary">{shulName}</h1>
              <p className="text-sm text-muted-foreground">Member Details</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => navigate("/members")}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Members
            </Button>
            <Button variant="ghost" onClick={() => navigate("/dashboard")}>
              Dashboard
            </Button>
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          {/* Member Header Card */}
          <Card className="shadow-elegant mb-6">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-3xl mb-2">
                    {member.first_name} {member.last_name}
                  </CardTitle>
                  <CardDescription className="text-base">
                    {member.hebrew_name && (
                      <span className="block mb-2">{member.hebrew_name}</span>
                    )}
                  </CardDescription>
                </div>
                <div className="text-right">
                  <div className="text-sm text-muted-foreground mb-1">Account Balance</div>
                  <div className={`text-3xl font-bold ${member.balance > 0 ? 'text-destructive' : member.balance < 0 ? 'text-green-600' : ''}`}>
                    ${Math.abs(member.balance || 0).toFixed(2)}
                    {member.balance > 0 && ' Due'}
                    {member.balance < 0 && ' Credit'}
                  </div>
                  <Button
                    className="mt-2 bg-gradient-primary"
                    onClick={() => setPaymentDialogOpen(true)}
                  >
                    <DollarSign className="h-4 w-4 mr-2" />
                    Record Payment
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-4 mb-4">
                {member.email && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="h-4 w-4" />
                    <span>{member.email}</span>
                  </div>
                )}
                {(member.phone || member.mobile) && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="h-4 w-4" />
                    <span>{member.mobile || member.phone}</span>
                  </div>
                )}
                {member.address && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="h-4 w-4" />
                    <span>{member.city}, {member.state}</span>
                  </div>
                )}
              </div>

              {/* Financial Summary Cards */}
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-border">
                <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                  <FileText className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Total Invoiced</p>
                    <p className="text-lg font-semibold">${financialSummary.totalInvoiced.toFixed(2)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                  <CreditCard className="h-5 w-5 text-green-600" />
                  <div>
                    <p className="text-xs text-muted-foreground">Total Paid</p>
                    <p className="text-lg font-semibold text-green-600">${financialSummary.totalPaid.toFixed(2)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                  <Receipt className="h-5 w-5 text-destructive" />
                  <div>
                    <p className="text-xs text-muted-foreground">Outstanding</p>
                    <p className="text-lg font-semibold text-destructive">${financialSummary.outstandingBalance.toFixed(2)}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tabs */}
          <Tabs defaultValue="profile" className="w-full">
            <TabsList className="grid w-full grid-cols-6">
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="invoices">Invoices</TabsTrigger>
              <TabsTrigger value="payments">Payments</TabsTrigger>
              <TabsTrigger value="subscriptions">Subscriptions</TabsTrigger>
              <TabsTrigger value="payment-methods">Cards</TabsTrigger>
              <TabsTrigger value="family">Family</TabsTrigger>
            </TabsList>

            <TabsContent value="profile">
              <MemberProfileTab member={member} onUpdate={fetchMember} />
            </TabsContent>

            <TabsContent value="invoices">
              <MemberInvoicesTab
                memberId={member.id}
                memberEmail={member.email}
                memberPhone={member.mobile || member.phone}
                memberName={`${member.first_name} ${member.last_name}`}
                onDataChanged={fetchMember}
              />
            </TabsContent>

            <TabsContent value="payments">
              <MemberPaymentsTab
                memberId={member.id}
                memberEmail={member.email}
                memberPhone={member.mobile || member.phone}
                onDataChanged={fetchMember}
              />
            </TabsContent>

            <TabsContent value="subscriptions">
              <MemberSubscriptionsTab
                memberId={member.id}
                memberEmail={member.email}
                memberPhone={member.mobile || member.phone}
              />
            </TabsContent>

            <TabsContent value="payment-methods">
              <MemberPaymentMethodsTab memberId={member.id} shulId={member.shul_id} />
            </TabsContent>

            <TabsContent value="family">
              <MemberFamilyTab member={member} />
            </TabsContent>
          </Tabs>
        </div>
      </main>

      <BulkPaymentDialog
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        onPaymentRecorded={fetchMember}
        preselectedMemberId={member.id}
      />
    </div>
  );
};

export default MemberDetail;
