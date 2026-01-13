import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Pause, Play, X, Edit, ExternalLink, Download, Mail, MessageSquare, Phone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { AddSubscriptionDialog } from "./AddSubscriptionDialog";
import { QuickActionsDropdown, QuickAction } from "@/components/ui/quick-actions-dropdown";

interface MemberSubscriptionsTabProps {
  memberId: string;
  memberEmail?: string;
  memberPhone?: string;
}

export function MemberSubscriptionsTab({ memberId, memberEmail, memberPhone }: MemberSubscriptionsTabProps) {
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

  const deleteSubscription = async (subscriptionId: string) => {
    if (!confirm("Are you sure you want to delete this subscription? This action cannot be undone.")) return;

    try {
      const { error } = await supabase
        .from('subscriptions')
        .delete()
        .eq('id', subscriptionId);

      if (error) {
        // Check for Foreign Key Violation (Postgres code 23503 or HTTP 409)
        if (error.code === '23503' || parseInt(error.code || '0') === 409 || error.message?.includes('foreign key')) {
          toast.error("Cannot delete subscription with existing invoices.");
          // Optional: Offer to cancel it? For now just stop.
          // Or auto-cancel?
          const { error: cancelError } = await supabase
            .from('subscriptions')
            .update({ status: 'cancelled' })
            .eq('id', subscriptionId);

          if (!cancelError) {
            toast.success("Subscription marked as Cancelled instead.");
            fetchSubscriptions();
            return;
          }
        }
        throw error;
      }

      toast.success("Subscription deleted");
      fetchSubscriptions();
    } catch (error: any) {
      console.error('Error deleting subscription:', error);
      toast.error('Failed to delete subscription');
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

  const getQuickActions = (subscription: any): QuickAction[] => {
    const actions: QuickAction[] = [
      {
        label: "Download details",
        icon: <Download className="h-4 w-4" />,
        onClick: () => {
          console.log('Download subscription', subscription.id);
        },
      },
      {
        label: "Email subscription details",
        icon: <Mail className="h-4 w-4" />,
        onClick: () => {
          if (memberEmail) {
            const subject = `Subscription: ${subscription.subscription_name}`;
            const body = `Subscription details:\n- Amount: $${Number(subscription.amount).toFixed(2)}\n- Frequency: ${subscription.frequency}\n- Status: ${subscription.status}`;
            window.open(`mailto:${memberEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, '_blank');
          }
        },
        disabled: !memberEmail,
      },
      {
        label: "Share to WhatsApp",
        icon: <MessageSquare className="h-4 w-4" />,
        onClick: () => {
          if (memberPhone) {
            const cleanPhone = memberPhone.replace(/\D/g, '');
            const message = `Subscription: ${subscription.subscription_name} - $${Number(subscription.amount).toFixed(2)}/${subscription.frequency}`;
            window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`, '_blank');
          }
        },
        disabled: !memberPhone,
      },
      {
        label: "Text subscription details",
        icon: <Phone className="h-4 w-4" />,
        onClick: () => {
          if (memberPhone) {
            const cleanPhone = memberPhone.replace(/\D/g, '');
            const message = `Subscription: ${subscription.subscription_name} - $${Number(subscription.amount).toFixed(2)}/${subscription.frequency}`;
            window.open(`sms:${cleanPhone}?body=${encodeURIComponent(message)}`, '_blank');
          }
        },
        disabled: !memberPhone,
      },
    ];

    if (subscription.status === 'active') {
      actions.push({
        label: "Pause subscription",
        icon: <Pause className="h-4 w-4" />,
        onClick: () => updateSubscriptionStatus(subscription.id, 'paused'),
      });
    }

    if (subscription.status === 'paused') {
      actions.push({
        label: "Resume subscription",
        icon: <Play className="h-4 w-4" />,
        onClick: () => updateSubscriptionStatus(subscription.id, 'active'),
      });
    }

    if (subscription.status !== 'cancelled') {
      actions.push({
        label: "Cancel subscription",
        icon: <X className="h-4 w-4" />,
        onClick: () => updateSubscriptionStatus(subscription.id, 'cancelled'),
        destructive: true,
      });
    }

    actions.push({
      label: "Delete subscription",
      icon: <Trash2 className="h-4 w-4" />,
      onClick: () => deleteSubscription(subscription.id),
      destructive: true,
    });



    if (subscription.status === 'active' || subscription.status === 'past_due') {
      actions.push({
        label: "Run billing now",
        icon: <Play className="h-4 w-4" />,
        onClick: async () => {
          try {
            toast.loading("Processing billing...", { id: "process-billing" });
            const { data: { session } } = await supabase.auth.getSession();
            const { data, error } = await supabase.functions.invoke('process-recurring-billing', {
              body: { subscription_id: subscription.id },
              headers: {
                Authorization: `Bearer ${session?.access_token}`
              }
            });

            if (error) throw error;
            if (data.error) throw new Error(data.error);

            console.log("Full Billing Response:", data); // DEBUGGING

            // Check specifically for payment failures
            const result = data.results?.[0];

            if (result && result.status !== 'success' && result.status !== 'invoice_generated') {
              // Catch-all for any non-success status
              const debugInfo = result.debug ? JSON.stringify(result.debug) : "";
              throw new Error(`Billing Error: ${result.error || result.status || "Unknown Status"} DEBUG_DATA: ${debugInfo}`);
            }

            if (result) {
              if (result.status === 'payment_failed') {
                const debugInfo = result.debug ? JSON.stringify(result.debug) : "";
                throw new Error(`Payment Failed: ${result.error} DEBUG_DATA: ${debugInfo}`);
              }

              if (result.status === 'invoice_generated' && subscription.billing_type === 'recurring_cc') {
                throw new Error("Billing ran, but NO CARD was found on file. Detailed Status: Invoice Generated Only.");
              }
            }

            toast.success("Billing processed successfully", { id: "process-billing" });
            fetchSubscriptions();
          } catch (err: any) {
            console.error('Error running billing:', err);
            toast.error(err.message || "Failed to process billing", { id: "process-billing" });
          }
        },
      });
    }

    return actions;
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
                  <TableHead>Billing</TableHead>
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
                      <Badge
                        variant="outline"
                        className={subscription.billing_type === 'recurring_cc'
                          ? 'border-green-500 text-green-700 bg-green-50'
                          : 'border-blue-500 text-blue-700 bg-blue-50'}
                      >
                        {subscription.billing_type === 'recurring_cc' ? 'Auto CC' : 'Invoiced'}
                      </Badge>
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
                      <div className="flex gap-1">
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
                        <QuickActionsDropdown actions={getQuickActions(subscription)} />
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
                Add recurring subscriptions or campaign pledges for this member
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
