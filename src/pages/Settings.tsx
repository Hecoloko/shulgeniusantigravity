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
import { UserManagement } from "@/components/settings/UserManagement";
import { ProcessorSettings } from "@/components/settings/ProcessorSettings";
import { DefaultProcessorSetting } from "@/components/settings/DefaultProcessorSetting";
import { CommunicationsSettings } from "@/components/settings/CommunicationsSettings";
import { WebsiteSettings } from "@/components/settings/WebsiteSettings";
import { RecurringBillingManagement } from "@/components/settings/RecurringBillingManagement";
import { CSVDataImporter } from "@/components/settings/CSVDataImporter";
import { MinyanScheduleSettings } from "@/components/settings/MinyanScheduleSettings";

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


      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Settings & Configuration (Updated)</h2>
          <p className="text-muted-foreground">Manage your shul's settings, payment processors, website, and integrations</p>
        </div>

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-8">
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="users">Users & Admins</TabsTrigger>
            <TabsTrigger value="website">Website</TabsTrigger>
            <TabsTrigger value="financial">Financial</TabsTrigger>
            <TabsTrigger value="billing">Billing</TabsTrigger>
            <TabsTrigger value="communications">Communications</TabsTrigger>
            <TabsTrigger value="quickbooks">QuickBooks</TabsTrigger>
            <TabsTrigger value="import">Import</TabsTrigger>
          </TabsList>

          <TabsContent value="general">
            <ShulInfoSettings />
          </TabsContent>

          <TabsContent value="users">
            <UserManagement />
          </TabsContent>

          <TabsContent value="website">
            <div className="space-y-6">
              <WebsiteSettings />
              <MinyanScheduleSettings />
            </div>
          </TabsContent>

          <TabsContent value="financial">
            <div className="space-y-6">
              <RecurringBillingManagement />
              <ProcessorSettings />
              <DefaultProcessorSetting />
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
            <CommunicationsSettings />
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

          <TabsContent value="import">
            <CSVDataImporter />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Settings;