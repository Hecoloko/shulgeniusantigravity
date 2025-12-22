import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Users, CreditCard, LogOut, Loader2, BarChart3, Plus, DollarSign, Calendar, Settings as SettingsIcon, Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ManageProcessorsDialog } from "@/components/campaigns/ManageProcessorsDialog";
import { CreateCampaignDialog } from "@/components/campaigns/CreateCampaignDialog";
import { useShulContext } from "@/contexts/ShulContext";

const Campaigns = () => {
  const navigate = useNavigate();
  const { activeShul, activeShulId, userId, roles } = useShulContext();

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<{ id: string; name: string } | null>(null);
  const [showProcessorsDialog, setShowProcessorsDialog] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (user && activeShulId) {
      fetchCampaigns();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, activeShulId]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      navigate("/auth");
      return;
    }

    setUser(session.user);
  };

  const fetchCampaigns = async () => {
    if (!activeShulId) return;

    try {
      setLoading(true);

      const { data, error } = await supabase
        .from('campaigns')
        .select(`
          *,
          campaign_processors(
            id,
            is_primary,
            processor_account:processor_accounts(
              account_name,
              processor:payment_processors(processor_type)
            )
          )
        `)
        .eq('shul_id', activeShulId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const returnedShulIds = [...new Set((data || []).map((c: any) => c.shul_id).filter(Boolean))];
      console.log('[Campaigns] Loaded campaigns:', {
        userId,
        roles,
        activeShulId,
        returnedShulIds,
        count: data?.length || 0,
      });

      setCampaigns(data || []);
    } catch (error: any) {
      console.error('Error fetching campaigns:', error);
      toast.error('Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  };

  const openProcessorsDialog = (campaignId: string, campaignName: string) => {
    setSelectedCampaign({ id: campaignId, name: campaignName });
    setShowProcessorsDialog(true);
  };

  const deleteCampaign = async (campaignId: string) => {
    try {
      const { error } = await supabase
        .from('campaigns')
        .delete()
        .eq('id', campaignId);

      if (error) throw error;
      toast.success('Campaign deleted successfully');
      fetchCampaigns();
    } catch (error: any) {
      console.error('Error deleting campaign:', error);
      toast.error('Failed to delete campaign');
    }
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

  const activeCampaigns = campaigns.filter(c => c.is_active);
  const totalGoals = activeCampaigns.reduce((sum, c) => sum + (Number(c.goal_amount) || 0), 0);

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
                <p className="text-sm text-muted-foreground">Campaign Management</p>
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
            <Button variant="ghost" onClick={() => navigate("/campaigns")} className="font-semibold">
              <DollarSign className="h-4 w-4 mr-2" />
              Campaigns
            </Button>
            <Button variant="ghost" onClick={() => navigate("/reports")}>
              <BarChart3 className="h-4 w-4 mr-2" />
              Reports
            </Button>
            <Button variant="ghost" onClick={() => navigate("/settings")}>
              <SettingsIcon className="h-4 w-4 mr-2" />
              Settings
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold mb-2">Campaigns & Memberships</h2>
            <p className="text-muted-foreground">Manage fundraising campaigns and recurring memberships</p>
          </div>
          <Button onClick={() => setShowCreateDialog(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create Campaign
          </Button>
        </div>

        {/* Quick Stats */}
        <div className="grid md:grid-cols-3 gap-6 mb-8">
          <Card className="shadow-elegant">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Active Campaigns
              </CardTitle>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{activeCampaigns.length}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {campaigns.length - activeCampaigns.length} inactive
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-elegant">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Goal Amount
              </CardTitle>
              <DollarSign className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${totalGoals.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground mt-1">Combined campaign goals</p>
            </CardContent>
          </Card>

          <Card className="shadow-elegant">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Campaign Types
              </CardTitle>
              <Calendar className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{new Set(campaigns.map(c => c.campaign_type)).size}</div>
              <p className="text-xs text-muted-foreground mt-1">Different campaign types</p>
            </CardContent>
          </Card>
        </div>

        {/* Campaigns Table */}
        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>All Campaigns</CardTitle>
            <CardDescription>
              View and manage all fundraising campaigns and membership programs
            </CardDescription>
          </CardHeader>
          <CardContent>
            {campaigns.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Campaign Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Payment Processors</TableHead>
                    <TableHead>Goal</TableHead>
                    <TableHead>Start Date</TableHead>
                    <TableHead>End Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campaigns.map((campaign) => (
                    <TableRow key={campaign.id}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{campaign.name}</div>
                          {campaign.description && (
                            <div className="text-xs text-muted-foreground">{campaign.description}</div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {campaign.campaign_type || 'General'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {campaign.campaign_processors && campaign.campaign_processors.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {campaign.campaign_processors.map((cp: any) => (
                              <Badge 
                                key={cp.id} 
                                variant={cp.is_primary ? "default" : "outline"}
                                className="text-xs"
                              >
                                {cp.processor_account?.account_name} 
                                {cp.is_primary && " (Primary)"}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted-foreground text-sm">None</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {campaign.goal_amount ? `$${Number(campaign.goal_amount).toLocaleString()}` : '-'}
                      </TableCell>
                      <TableCell>
                        {campaign.start_date ? format(new Date(campaign.start_date), 'MMM dd, yyyy') : '-'}
                      </TableCell>
                      <TableCell>
                        {campaign.end_date ? format(new Date(campaign.end_date), 'MMM dd, yyyy') : 'Ongoing'}
                      </TableCell>
                      <TableCell>
                        <Badge className={campaign.is_active ? 'bg-green-500' : 'bg-gray-500'}>
                          {campaign.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openProcessorsDialog(campaign.id, campaign.name)}
                          >
                            <SettingsIcon className="h-4 w-4 mr-2" />
                            Processors
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Campaign</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to delete "{campaign.name}"? This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteCampaign(campaign.id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-12">
                <DollarSign className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No Campaigns Yet</h3>
                <p className="text-muted-foreground mb-4">
                  Create your first campaign to start fundraising or manage memberships
                </p>
                <Button onClick={() => setShowCreateDialog(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Campaign
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Campaign Types Info */}
        <div className="grid md:grid-cols-3 gap-6 mt-8">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Membership Campaigns</CardTitle>
              <CardDescription>Annual or recurring membership dues</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Set up different membership tiers with fixed or recurring payments
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Building Fund</CardTitle>
              <CardDescription>Capital campaigns for facilities</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Track donations towards building improvements and capital projects
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Special Campaigns</CardTitle>
              <CardDescription>One-time or seasonal fundraising</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Create campaigns for specific events, programs, or needs
              </p>
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Create Campaign Dialog */}
      <CreateCampaignDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onCampaignCreated={fetchCampaigns}
      />

      {/* Manage Processors Dialog */}
      {selectedCampaign && (
        <ManageProcessorsDialog
          open={showProcessorsDialog}
          onOpenChange={setShowProcessorsDialog}
          campaignId={selectedCampaign.id}
          campaignName={selectedCampaign.name}
          onProcessorsUpdated={fetchCampaigns}
        />
      )}
    </div>
  );
};

export default Campaigns;
