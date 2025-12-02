import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Pause, Play, X } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { AddSubscriptionDialog } from "./AddSubscriptionDialog";

interface MemberSubscriptionsTabProps {
  memberId: string;
}

export function MemberSubscriptionsTab({ memberId }: MemberSubscriptionsTabProps) {
  const [loading, setLoading] = useState(true);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [showAddDialog, setShowAddDialog] = useState(false);

  useEffect(() => {
    fetchSubscriptions();
  }, [memberId]);

  const fetchSubscriptions = async () => {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select(`
          *,
          campaign:campaigns(name, campaign_type)
        `)
        .eq('person_id', memberId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSubscriptions(data || []);
    } catch (error: any) {
      console.error('Error fetching subscriptions:', error);
      toast.error('Failed to load subscriptions');
    } finally {
      setLoading(false);
    }
  };

  const updateSubscriptionStatus = async (subscriptionId: string, newStatus: 'active' | 'paused' | 'cancelled' | 'expired') => {
    try {
      const { error } = await supabase
        .from('subscriptions')
        .update({ status: newStatus })
        .eq('id', subscriptionId);

      if (error) throw error;
      toast.success(`Subscription ${newStatus}`);
      fetchSubscriptions();
    } catch (error: any) {
      console.error('Error updating subscription:', error);
      toast.error('Failed to update subscription');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-500';
      case 'paused': return 'bg-yellow-500';
      case 'cancelled': return 'bg-red-500';
      case 'expired': return 'bg-gray-500';
      default: return 'bg-gray-500';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Recurring Memberships & Subscriptions</CardTitle>
              <CardDescription>
                Manage recurring membership dues and campaign pledges
              </CardDescription>
            </div>
            <Button onClick={() => setShowAddDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Subscription
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {subscriptions.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campaign</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Frequency</TableHead>
                  <TableHead>Next Billing</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.map((subscription) => (
                  <TableRow key={subscription.id}>
                    <TableCell>
                      <div>
                        <div className="font-medium">{subscription.subscription_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {subscription.campaign?.name}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {subscription.campaign?.campaign_type || 'General'}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">
                      ${Number(subscription.amount).toFixed(2)}
                    </TableCell>
                    <TableCell className="capitalize">
                      {subscription.frequency}
                    </TableCell>
                    <TableCell>
                      {subscription.next_billing_date 
                        ? format(new Date(subscription.next_billing_date), 'MMM dd, yyyy')
                        : '-'}
                    </TableCell>
                    <TableCell>
                      <Badge className={getStatusColor(subscription.status)}>
                        {subscription.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        {subscription.status === 'active' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => updateSubscriptionStatus(subscription.id, 'paused')}
                          >
                            <Pause className="h-4 w-4" />
                          </Button>
                        )}
                        {subscription.status === 'paused' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => updateSubscriptionStatus(subscription.id, 'active')}
                          >
                            <Play className="h-4 w-4" />
                          </Button>
                        )}
                        {subscription.status !== 'cancelled' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => updateSubscriptionStatus(subscription.id, 'cancelled')}
                          >
                            <X className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12">
              <h3 className="text-lg font-semibold mb-2">No Subscriptions</h3>
              <p className="text-muted-foreground mb-4">
                Add recurring membership dues or campaign pledges for this member
              </p>
              <Button onClick={() => setShowAddDialog(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Add Subscription
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <AddSubscriptionDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
        memberId={memberId}
        onSubscriptionAdded={fetchSubscriptions}
      />
    </>
  );
}