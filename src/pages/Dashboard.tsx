import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, CreditCard, LogOut, Loader2, BarChart3, DollarSign, Settings as SettingsIcon, FileText, Armchair, AlertTriangle, Eye } from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { ShulSwitcher } from "@/components/ShulSwitcher";
import { useShulValidation } from "@/hooks/useShulValidation";

const Dashboard = () => {
  const navigate = useNavigate();
  // Require admin roles to access the dashboard
  const { shul, loading, error, userId } = useShulValidation({
    requiredRoles: ['shul_admin', 'super_admin']
  });

  // Fetch dashboard stats
  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats", shul?.id],
    queryFn: async () => {
      const [membersResult, campaignsResult, invoicesResult] = await Promise.all([
        supabase.from("people").select("id", { count: "exact", head: true }),
        supabase.from("campaigns").select("id", { count: "exact", head: true }),
        supabase.from("invoices").select("balance_due").neq("status", "paid").neq("status", "cancelled"),
      ]);

      const totalOutstanding = invoicesResult.data?.reduce((sum, inv) => sum + (inv.balance_due || 0), 0) || 0;

      return {
        memberCount: membersResult.count || 0,
        campaignCount: campaignsResult.count || 0,
        outstandingAmount: totalOutstanding,
      };
    },
    enabled: !!shul,
  });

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

  // Show error state if shul validation failed
  if (error || !shul) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-hero p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <div className="h-12 w-12 rounded-lg bg-destructive/10 flex items-center justify-center">
                <AlertTriangle className="h-6 w-6 text-destructive" />
              </div>
            </div>
            <CardTitle className="text-xl">Account Configuration Error</CardTitle>
            <CardDescription>
              {error || "Your account is not properly configured. Please contact support or try signing up again."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button 
              variant="outline" 
              className="w-full"
              onClick={handleSignOut}
            >
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out & Try Again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Header */}
      <header className="border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <ShulSwitcher currentShulName={shul.name} />
            <div className="flex items-center gap-4">
              <Button 
                variant="outline" 
                onClick={() => navigate(`/s/${shul.slug}/portal`)}
              >
                <Eye className="h-4 w-4 mr-2" />
                View Member Portal
              </Button>
              <Button variant="outline" onClick={handleSignOut}>
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </Button>
            </div>
          </div>
          
          {/* Navigation Menu */}
          <nav className="flex gap-2 overflow-x-auto">
            <Button 
              variant="ghost" 
              onClick={() => navigate("/dashboard")}
              className="font-semibold"
            >
              Dashboard
            </Button>
            <Button 
              variant="ghost" 
              onClick={() => navigate("/members")}
            >
              <Users className="h-4 w-4 mr-2" />
              Members
            </Button>
            <Button 
              variant="ghost" 
              onClick={() => navigate("/invoices")}
            >
              <CreditCard className="h-4 w-4 mr-2" />
              Invoices
            </Button>
            <Button 
              variant="ghost" 
              onClick={() => navigate("/campaigns")}
            >
              <DollarSign className="h-4 w-4 mr-2" />
              Campaigns
            </Button>
            <Button 
              variant="ghost" 
              onClick={() => navigate("/reports")}
            >
              <BarChart3 className="h-4 w-4 mr-2" />
              Reports
            </Button>
            <Button 
              variant="ghost" 
              onClick={() => navigate("/forms")}
            >
              <FileText className="h-4 w-4 mr-2" />
              Forms
            </Button>
            <Button 
              variant="ghost" 
              onClick={() => navigate("/seating")}
            >
              <Armchair className="h-4 w-4 mr-2" />
              Seating
            </Button>
            <Button 
              variant="ghost" 
              onClick={() => navigate("/settings")}
            >
              <SettingsIcon className="h-4 w-4 mr-2" />
              Settings
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8 animate-fade-in">
          <h2 className="text-3xl font-bold mb-2">Welcome back!</h2>
          <p className="text-muted-foreground">Here's what's happening with {shul.name} today.</p>
        </div>

        {/* Quick Stats */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card 
            className="animate-fade-in shadow-elegant cursor-pointer hover:shadow-lg transition-shadow" 
            style={{ animationDelay: "0.1s" }}
            onClick={() => navigate("/members")}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Members
              </CardTitle>
              <Users className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.memberCount || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats?.memberCount === 0 ? "No members yet" : "Click to view all"}
              </p>
            </CardContent>
          </Card>

          <Card 
            className="animate-fade-in shadow-elegant cursor-pointer hover:shadow-lg transition-shadow" 
            style={{ animationDelay: "0.2s" }}
            onClick={() => navigate("/campaigns")}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Active Campaigns
              </CardTitle>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.campaignCount || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats?.campaignCount === 0 ? "Start your first campaign" : "Click to view all"}
              </p>
            </CardContent>
          </Card>

          <Card 
            className="animate-fade-in shadow-elegant cursor-pointer hover:shadow-lg transition-shadow" 
            style={{ animationDelay: "0.3s" }}
            onClick={() => navigate("/invoices")}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Outstanding Invoices
              </CardTitle>
              <CreditCard className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                ${(stats?.outstandingAmount || 0).toFixed(2)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats?.outstandingAmount === 0 ? "All clear" : "Click to view invoices"}
              </p>
            </CardContent>
          </Card>

          <Card 
            className="animate-fade-in shadow-elegant cursor-pointer hover:shadow-lg transition-shadow" 
            style={{ animationDelay: "0.4s" }}
            onClick={() => navigate("/reports")}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Reports & Analytics
              </CardTitle>
              <BarChart3 className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">View</div>
              <p className="text-xs text-muted-foreground mt-1">Click to see insights</p>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card className="animate-fade-in" style={{ animationDelay: "0.5s" }}>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Get started with common tasks</CardDescription>
          </CardHeader>
          <CardContent className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Button 
              variant="outline" 
              className="justify-start h-auto py-4 px-6"
              onClick={() => navigate("/members")}
            >
              <Users className="h-5 w-5 mr-3 text-primary" />
              <div className="text-left">
                <div className="font-semibold">Manage Members</div>
                <div className="text-xs text-muted-foreground">View, add, and edit member profiles</div>
              </div>
            </Button>
            <Button 
              variant="outline" 
              className="justify-start h-auto py-4 px-6"
              onClick={() => navigate("/invoices")}
            >
              <CreditCard className="h-5 w-5 mr-3 text-primary" />
              <div className="text-left">
                <div className="font-semibold">Create Invoice</div>
                <div className="text-xs text-muted-foreground">Bill members and track payments</div>
              </div>
            </Button>
            <Button 
              variant="outline" 
              className="justify-start h-auto py-4 px-6"
              onClick={() => navigate("/campaigns")}
            >
              <DollarSign className="h-5 w-5 mr-3 text-primary" />
              <div className="text-left">
                <div className="font-semibold">Manage Campaigns</div>
                <div className="text-xs text-muted-foreground">Memberships and fundraising</div>
              </div>
            </Button>
            <Button 
              variant="outline" 
              className="justify-start h-auto py-4 px-6"
              onClick={() => navigate("/reports")}
            >
              <BarChart3 className="h-5 w-5 mr-3 text-primary" />
              <div className="text-left">
                <div className="font-semibold">View Reports</div>
                <div className="text-xs text-muted-foreground">Analytics and data exports</div>
              </div>
            </Button>
            <Button 
              variant="outline" 
              className="justify-start h-auto py-4 px-6"
              onClick={() => navigate("/forms")}
            >
              <FileText className="h-5 w-5 mr-3 text-primary" />
              <div className="text-left">
                <div className="font-semibold">Form Builder</div>
                <div className="text-xs text-muted-foreground">Create custom forms</div>
              </div>
            </Button>
            <Button 
              variant="outline" 
              className="justify-start h-auto py-4 px-6"
              onClick={() => navigate("/seating")}
            >
              <Armchair className="h-5 w-5 mr-3 text-primary" />
              <div className="text-left">
                <div className="font-semibold">Seating Charts</div>
                <div className="text-xs text-muted-foreground">Manage seat assignments</div>
              </div>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Dashboard;
