import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2, CreditCard, Trash2, Plus, Star } from "lucide-react";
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
import { AddPaymentMethodDialog } from "./AddPaymentMethodDialog";

interface MemberPaymentMethodsTabProps {
  memberId: string;
}

export function MemberPaymentMethodsTab({ memberId }: MemberPaymentMethodsTabProps) {
  const [loading, setLoading] = useState(true);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [removingMethod, setRemovingMethod] = useState<string | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);

  useEffect(() => {
    fetchPaymentMethods();
  }, [memberId]);

  const fetchPaymentMethods = async () => {
    try {
      const { data, error } = await supabase
        .from('payment_methods')
        .select(`
          *,
          processor:processor_accounts(account_name)
        `)
        .eq('person_id', memberId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPaymentMethods(data || []);
    } catch (error: any) {
      console.error('Error fetching payment methods:', error);
      toast.error('Failed to load payment methods');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveCard = async (paymentMethodId: string) => {
    try {
      const { error } = await supabase
        .from('payment_methods')
        .delete()
        .eq('id', paymentMethodId);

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

  const handleSetDefault = async (paymentMethodId: string) => {
    try {
      // Remove default from all other methods
      await supabase
        .from('payment_methods')
        .update({ is_default: false })
        .eq('person_id', memberId);

      // Set this one as default
      const { error } = await supabase
        .from('payment_methods')
        .update({ is_default: true })
        .eq('id', paymentMethodId);

      if (error) throw error;
      toast.success('Default payment method updated');
      fetchPaymentMethods();
    } catch (error: any) {
      console.error('Error setting default:', error);
      toast.error('Failed to update default payment method');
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
            <Button onClick={() => setShowAddDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Card
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {paymentMethods.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Card</TableHead>
                  <TableHead>Last 4</TableHead>
                  <TableHead>Cardholder</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Processor</TableHead>
                  <TableHead>Default</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paymentMethods.map((method) => (
                  <TableRow key={method.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-muted-foreground" />
                        <span>{getCardBrand(method.brand)}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono">
                      •••• {method.last4}
                    </TableCell>
                    <TableCell>
                      {method.cardholder_name || '-'}
                    </TableCell>
                    <TableCell>
                      {method.exp_month && method.exp_year
                        ? `${method.exp_month.toString().padStart(2, '0')}/${method.exp_year}`
                        : '-'}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {method.processor?.account_name || 'Unknown'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {method.is_default ? (
                        <Badge className="bg-primary">Default</Badge>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleSetDefault(method.id)}
                          title="Set as default"
                        >
                          <Star className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setRemovingMethod(method.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12">
              <CreditCard className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No Saved Payment Methods</h3>
              <p className="text-muted-foreground mb-4">
                Add a card for recurring billing
              </p>
              <Button onClick={() => setShowAddDialog(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Add Card
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <AddPaymentMethodDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
        memberId={memberId}
        onPaymentMethodAdded={fetchPaymentMethods}
      />

      <AlertDialog open={!!removingMethod} onOpenChange={() => setRemovingMethod(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Payment Method?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the saved card. Future recurring charges will fail until a new payment method is added.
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
