import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, CreditCard, LogOut, Loader2, BarChart3, DollarSign, Settings as SettingsIcon, FileText, Armchair, AlertTriangle, Eye } from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { ShulSwitcher } from "@/components/ShulSwitcher";
import { AdminNav } from "@/components/AdminNav";
import { useShulContext } from "@/contexts/ShulContext";
import { Skeleton } from "@/components/ui/skeleton";

const Dashboard = () => {
  const navigate = useNavigate();
  // Require admin roles to access the dashboard
  // Dashboard consumes context, assuming layout has already validated
  const { activeShul: shul } = useShulContext();

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats", shul?.id],
    queryFn: async () => {
      if (!shul?.id) return { memberCount: 0, campaignCount: 0, outstandingAmount: 0 };

      console.log('Dashboard: Fetching stats for shul:', shul.id, shul.name);

      const { data, error } = await supabase
        .rpc('get_shul_stats', { p_shul_id: shul.id });

      if (error) {
        console.error('Error fetching dashboard stats:', error);
        throw error;
      }

      console.log('Dashboard: Stats received:', data);

      // data is returned as JSON object based on our SQL function
      const stats = data as any;

      return {
        memberCount: stats?.member_count || 0,
        campaignCount: stats?.campaign_count || 0,
        outstandingAmount: stats?.total_outstanding || 0,
        // We can expose more stats here later if needed
      };
    },
    enabled: !!shul?.id,
  });

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out successfully");
    navigate("/auth");
  };

  if (!shul) return null; // Should not happen if guarded by layout

  return (
    <div className="min-h-screen bg-gradient-hero">


      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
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
              <div className="text-2xl font-bold">
                {stats ? stats.memberCount : <Skeleton className="h-8 w-16" />}
              </div>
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
              <div className="text-2xl font-bold">
                {stats ? stats.campaignCount : <Skeleton className="h-8 w-16" />}
              </div>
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
                {stats ? `$${(stats.outstandingAmount || 0).toFixed(2)}` : <Skeleton className="h-8 w-24" />}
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
