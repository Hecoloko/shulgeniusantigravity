import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CreditCard, Plus, Trash2, Star, Loader2 } from "lucide-react";
import { AddPaymentMethodDialog } from "./AddPaymentMethodDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface PaymentMethodsListProps {
    shulId: string;
    personId: string;
    processorAccountId?: string; // If known, strictly filter or use as default for adding
}

export function PaymentMethodsList({ shulId, personId, processorAccountId }: PaymentMethodsListProps) {
    const [methods, setMethods] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isAddOpen, setIsAddOpen] = useState(false);

    // We need a processor account ID to open the add dialog (for credentials).
    // If not passed, we might need to fetch the primary one for the shul?
    // For now, assume it's passed or we fetch active one.
    const [activeProcessorId, setActiveProcessorId] = useState<string | null>(processorAccountId || null);

    useEffect(() => {
        fetchMethods();
        if (!processorAccountId) fetchPrimaryProcessor();
    }, [shulId, personId]);

    const fetchPrimaryProcessor = async () => {
        // Find a processor account for this shul.
        // We removed 'is_active' filter strictly or check if any exist?
        // Let's just get the first one for now to ensure we have an ID for credentials.
        const { data } = await supabase
            .from('processor_accounts')
            .select('id')
            .eq('shul_id', shulId)
            .limit(1)
            .maybeSingle(); // Use maybeSingle to avoid 406 error if multiple (though limit 1 handles it)

        if (data) {
            setActiveProcessorId(data.id);
        } else {
            // Debug: Why no processor?
            console.warn("PaymentMethodsList: No processor account found for shul", shulId);
        }
    };

    const fetchMethods = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('sola_payment_methods')
            .select('id, brand, last4, label, cardholder_name, sola_payment_method_id, is_default')
            .eq('person_id', personId)
            .eq('status', 'active')
            .order('is_default', { ascending: false });

        if (!error && data) {
            setMethods(data);
        }
        setLoading(false);
    };

    const handleDelete = async (id: string, solaId: string) => {
        if (!confirm("Are you sure you want to delete this payment method?")) return;

        // Logical delete in DB
        // Optionally call Sola API to delete?
        // Let's just update status to 'deleted'
        const { error: error1 } = await supabase
            .from('sola_payment_methods')
            .update({ status: 'deleted' })
            .eq('id', id);

        // Also delete from public payment_methods table
        const { error: error2 } = await supabase
            .from('payment_methods')
            .delete()
            .eq('sola_payment_method_id', solaId);

        if (error1 || error2) {
            console.error("Delete failed", error1, error2);
            toast.error("Failed to delete method completely");
        } else {
            toast.success("Method deleted");
            // clear from local state immediately to force UI update
            setMethods(prev => prev.filter(m => m.id !== id));
            fetchMethods();
        }
    };

    const handleSetDefault = async (id: string) => {
        // 1. Unset others
        await supabase
            .from('sola_payment_methods')
            .update({ is_default: false })
            .eq('person_id', personId);

        // 2. Set new default
        const { error } = await supabase
            .from('sola_payment_methods')
            .update({ is_default: true })
            .eq('id', id);

        if (error) toast.error("Failed to update default");
        else {
            toast.success("Default updated");
            fetchMethods();
        }
    };

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                <div>
                    <CardTitle>Saved Cards</CardTitle>
                    <CardDescription>Manage your saved cards and bank accounts</CardDescription>
                </div>
                <Button
                    onClick={() => setIsAddOpen(true)}
                    size="sm"
                    disabled={!activeProcessorId}
                    title={!activeProcessorId ? "No payment processor configured" : "Add Payment Method"}
                >
                    <Plus className="mr-2 h-4 w-4" /> Add Card
                </Button>
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className="flex justify-center p-4">
                        <Loader2 className="animate-spin" />
                    </div>
                ) : methods.length === 0 ? (
                    <div className="text-center text-muted-foreground p-4">
                        No saved payment methods.
                    </div>
                ) : (
                    <div className="space-y-3">
                        {methods.map(method => (
                            <div key={method.id} className="flex items-center justify-between p-3 border rounded-lg">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                                        <CreditCard className="h-5 w-5 text-muted-foreground" />
                                    </div>
                                    <div>
                                        <div className="font-medium flex items-center gap-2">
                                            {method.cardholder_name || method.label || `${method.brand} ending in ${method.last4}`}
                                            {method.is_default && <Badge variant="secondary" className="text-xs">Default</Badge>}
                                        </div>
                                        <div className="text-sm text-muted-foreground">
                                            Expires {method.exp_month}/{method.exp_year}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {!method.is_default && (
                                        <Button variant="ghost" size="sm" onClick={() => handleSetDefault(method.id)}>
                                            Set Default
                                        </Button>
                                    )}
                                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(method.id, method.sola_payment_method_id)}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>

            {activeProcessorId && (
                <AddPaymentMethodDialog
                    open={isAddOpen}
                    onOpenChange={setIsAddOpen}
                    shulId={shulId}
                    personId={personId}
                    processorAccountId={activeProcessorId}
                    onSuccess={fetchMethods}
                />
            )}
        </Card>
    );
}
