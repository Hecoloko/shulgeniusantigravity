import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Building2, LogOut, Loader2, Users, CreditCard, DollarSign, BarChart3, Settings as SettingsIcon } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ItemsSettings } from "@/components/settings/ItemsSettings";
import { TagsSettings } from "@/components/settings/TagsSettings";
import { ShulInfoSettings } from "@/components/settings/ShulInfoSettings";
import { ProcessorSettings } from "@/components/settings/ProcessorSettings";

const Settings = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
      navigate("/auth");
      return;
    }

    setUser(session.user);
    setLoading(false);
  };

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

  const shulName = user?.user_metadata?.shul_name || "Your Shul";
  const userName = user?.user_metadata?.full_name || user?.email;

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
                <p className="text-sm text-muted-foreground">Settings & Configuration</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right hidden md:block">
                <p className="text-sm font-medium">{userName}</p>
                <p className="text-xs text-muted-foreground">{user?.email}</p>
              </div>
              <Button variant="outline" onClick={handleSignOut}>
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </Button>
            </div>
          </div>
          
          {/* Navigation Menu */}
          <nav className="flex gap-2">
            <Button variant="ghost" onClick={() => navigate("/dashboard")}>
              Dashboard
            </Button>
            <Button variant="ghost" onClick={() => navigate("/members")}>
              <Users className="h-4 w-4 mr-2" />
              Members
            </Button>
            <Button variant="ghost" onClick={() => navigate("/invoices")}>
              <CreditCard className="h-4 w-4 mr-2" />
              Invoices
            </Button>
            <Button variant="ghost" onClick={() => navigate("/campaigns")}>
              <DollarSign className="h-4 w-4 mr-2" />
              Campaigns
            </Button>
            <Button variant="ghost" onClick={() => navigate("/reports")}>
              <BarChart3 className="h-4 w-4 mr-2" />
              Reports
            </Button>
            <Button variant="ghost" onClick={() => navigate("/settings")} className="font-semibold">
              <SettingsIcon className="h-4 w-4 mr-2" />
              Settings
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Settings & Configuration</h2>
          <p className="text-muted-foreground">Manage your shul's settings, payment processors, website, and integrations</p>
        </div>

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-6">
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="website">Website</TabsTrigger>
            <TabsTrigger value="financial">Financial</TabsTrigger>
            <TabsTrigger value="billing">Billing Customization</TabsTrigger>
            <TabsTrigger value="communications">Communications</TabsTrigger>
            <TabsTrigger value="quickbooks">QuickBooks Sync</TabsTrigger>
          </TabsList>
          
          <TabsContent value="general">
            <ShulInfoSettings />
          </TabsContent>
          
          <TabsContent value="website">
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle>Website Settings</CardTitle>
                <CardDescription>Configure your public-facing website settings</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Website configuration coming soon...</p>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="financial">
            <div className="space-y-6">
              <ProcessorSettings />
              <ItemsSettings />
              <TagsSettings />
            </div>
          </TabsContent>
          
          <TabsContent value="billing">
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle>Billing Customization</CardTitle>
                <CardDescription>Customize invoices, statements, and billing settings</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Billing customization coming soon...</p>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="communications">
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle>Communications</CardTitle>
                <CardDescription>Email templates, notifications, and messaging settings</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Communications settings coming soon...</p>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="quickbooks">
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle>QuickBooks Integration</CardTitle>
                <CardDescription>Sync your financial data with QuickBooks</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">QuickBooks sync coming soon...</p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Settings;