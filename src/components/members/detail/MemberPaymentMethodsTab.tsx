import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2, CreditCard, Trash2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface MemberPaymentMethodsTabProps {
  memberId: string;
}

export function MemberPaymentMethodsTab({ memberId }: MemberPaymentMethodsTabProps) {
  const [loading, setLoading] = useState(true);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [removingMethod, setRemovingMethod] = useState<string | null>(null);

  useEffect(() => {
    fetchPaymentMethods();
  }, [memberId]);

  const fetchPaymentMethods = async () => {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select(`
          *,
          campaign:campaigns(name, campaign_type)
        `)
        .eq('person_id', memberId)
        .not('metadata->saved_card', 'is', null)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSubscriptions(data || []);
    } catch (error: any) {
      console.error('Error fetching payment methods:', error);
      toast.error('Failed to load payment methods');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveCard = async (subscriptionId: string) => {
    try {
      const { error } = await supabase
        .from('subscriptions')
        .update({
          metadata: {
            saved_card: null
          }
        })
        .eq('id', subscriptionId);

      if (error) throw error;
      toast.success('Payment method removed successfully');
      fetchPaymentMethods();
    } catch (error: any) {
      console.error('Error removing payment method:', error);
      toast.error('Failed to remove payment method');
    } finally {
      setRemovingMethod(null);
    }
  };

  const getCardBrand = (brand: string) => {
    const brands: Record<string, string> = {
      'visa': 'Visa',
      'mastercard': 'Mastercard',
      'amex': 'American Express',
      'discover': 'Discover'
    };
    return brands[brand?.toLowerCase()] || brand || 'Card';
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
              <CardTitle>Saved Payment Methods</CardTitle>
              <CardDescription>
                Manage saved cards for recurring subscriptions
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {subscriptions.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campaign</TableHead>
                  <TableHead>Card</TableHead>
                  <TableHead>Last 4</TableHead>
                  <TableHead>Saved Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.map((subscription) => {
                  const savedCard = subscription.metadata?.saved_card;
                  if (!savedCard) return null;

                  return (
                    <TableRow key={subscription.id}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{subscription.campaign?.name}</div>
                          <div className="text-xs text-muted-foreground capitalize">
                            {subscription.campaign?.campaign_type}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <CreditCard className="h-4 w-4 text-muted-foreground" />
                          <span>{getCardBrand(savedCard.brand)}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono">
                        •••• {savedCard.last4}
                      </TableCell>
                      <TableCell>
                        {savedCard.saved_at 
                          ? format(new Date(savedCard.saved_at), 'MMM dd, yyyy')
                          : '-'}
                      </TableCell>
                      <TableCell>
                        <Badge className={subscription.status === 'active' ? 'bg-green-500' : 'bg-gray-500'}>
                          {subscription.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setRemovingMethod(subscription.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12">
              <CreditCard className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No Saved Payment Methods</h3>
              <p className="text-muted-foreground">
                Payment methods are saved automatically when processing subscription payments
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!removingMethod} onOpenChange={() => setRemovingMethod(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Payment Method?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the saved card for this subscription. Future recurring charges will fail until a new payment method is added.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => removingMethod && handleRemoveCard(removingMethod)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove Card
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
