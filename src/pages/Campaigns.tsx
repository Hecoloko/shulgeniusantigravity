import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LogOut, Loader2, Plus, DollarSign, Calendar, Settings as SettingsIcon, Trash2, Pencil, Goal } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ManageProcessorsDialog } from "@/components/campaigns/ManageProcessorsDialog";
import { CreateCampaignDialog } from "@/components/campaigns/CreateCampaignDialog";
import { EditCampaignDialog } from "@/components/campaigns/EditCampaignDialog";
import { CampaignLinkButton } from "@/components/campaigns/CampaignLinkButton";
import { useShulContext } from "@/contexts/ShulContext";

const Campaigns = () => {
  const navigate = useNavigate();
  const { activeShul, activeShulId, userId, roles } = useShulContext();

  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<any>(null);
  const [showProcessorsDialog, setShowProcessorsDialog] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);

  useEffect(() => {
    if (activeShulId) {
      fetchCampaigns();
    }
  }, [activeShulId]);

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

      setCampaigns(data || []);
    } catch (error: any) {
      console.error('Error fetching campaigns:', error);
      toast.error('Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  };

  const openProcessorsDialog = (campaign: any) => {
    setSelectedCampaign(campaign);
    setShowProcessorsDialog(true);
  };

  const openEditDialog = (campaign: any) => {
    setSelectedCampaign(campaign);
    setShowEditDialog(true);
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

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const activeCampaigns = campaigns.filter(c => c.is_active);
  const totalGoals = activeCampaigns.reduce((sum, c) => sum + (Number(c.goal_amount) || 0), 0);
  const driveCount = activeCampaigns.filter(c => c.campaign_type === 'drive').length;
  const bucketCount = activeCampaigns.filter(c => c.campaign_type === 'bucket').length;

  return (
    <div className="">
      {/* Header */}

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold mb-2">Drives & Funds</h2>
            <p className="text-muted-foreground">Manage fundraising buckets and drives</p>
          </div>
          <Button onClick={() => setShowCreateDialog(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create Drive / Fund
          </Button>
        </div>

        {/* Quick Stats */}
        <div className="grid md:grid-cols-3 gap-6 mb-8">
          <Card className="shadow-elegant">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Active Drives/Funds
              </CardTitle>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{activeCampaigns.length}</div>
              <div className="flex gap-3 text-xs text-muted-foreground mt-1">
                <span className="flex items-center gap-1"><Goal className="h-3 w-3" /> {driveCount} Drives</span>
                <span className="border-l pl-3"> {bucketCount} Buckets</span>
              </div>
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
              <p className="text-xs text-muted-foreground mt-1">Combined drive goals</p>
            </CardContent>
          </Card>

          <Card className="shadow-elegant">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Processor Status
              </CardTitle>
              <SettingsIcon className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {campaigns.filter(c => c.campaign_processors?.length > 0).length}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Drives with connected processors</p>
            </CardContent>
          </Card>
        </div>

        {/* Campaigns Table */}
        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>All Drives & Funds</CardTitle>
            <CardDescription>
              View and manage your buckets and drives
            </CardDescription>
          </CardHeader>
          <CardContent>
            {campaigns.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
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
                        <Badge
                          variant={campaign.campaign_type === 'drive' ? "default" : "secondary"}
                          className="capitalize"
                        >
                          {campaign.campaign_type === 'bucket' ? 'Fund (Bucket)' : 'Drive'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {campaign.campaign_processors && campaign.campaign_processors.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {campaign.campaign_processors.map((cp: any) => (
                              <Badge
                                key={cp.id}
                                variant={cp.is_primary ? "outline" : "outline"}
                                className={`text-[10px] ${cp.is_primary ? 'border-primary text-primary' : 'text-muted-foreground'}`}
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
                            onClick={() => openEditDialog(campaign)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {activeShul?.slug && (
                            <CampaignLinkButton
                              campaignId={campaign.id}
                              campaignName={campaign.name}
                              shulSlug={activeShul.slug}
                            />
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openProcessorsDialog(campaign)}
                          >
                            <SettingsIcon className="h-4 w-4" />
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
                <h3 className="text-lg font-semibold mb-2">No Drives or Funds Yet</h3>
                <p className="text-muted-foreground mb-4">
                  Create your first bucket or drive to start fundraising
                </p>
                <Button onClick={() => setShowCreateDialog(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Drive / Fund
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Info Cards */}
        <div className="grid md:grid-cols-2 gap-6 mt-8">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Funds (Buckets)</CardTitle>
              <CardDescription>For designations that never end</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Use buckets for things like <strong>General Fund</strong>, <strong>Kibbudim</strong>, or <strong>Membership</strong>. These are always available and don't usually have a specific target goal.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Drives (Goal-Based)</CardTitle>
              <CardDescription>For specific, time-bound fundraising</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Use drives for checks like <strong>Annual Dinner</strong>, <strong>Raffle</strong>, or <strong>Building Campaign</strong>. These should have a Goal Amount and/or an End Date.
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

      {/* Edit Campaign Dialog */}
      <EditCampaignDialog
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
        campaign={selectedCampaign}
        onCampaignUpdated={fetchCampaigns}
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
