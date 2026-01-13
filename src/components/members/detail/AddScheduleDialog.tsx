import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

interface AddScheduleDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    memberId: string;
    shulId: string;
    onScheduleAdded: () => void;
}

export function AddScheduleDialog({ open, onOpenChange, memberId, shulId, onScheduleAdded }: AddScheduleDialogProps) {
    const [loading, setLoading] = useState(false);
    const [methods, setMethods] = useState<any[]>([]);
    const [processors, setProcessors] = useState<any[]>([]);

    const [amount, setAmount] = useState("");
    const [description, setDescription] = useState("");
    const [frequency, setFrequency] = useState("month");
    const [interval, setInterval] = useState("1");
    const [nextRun, setNextRun] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMethodId, setSelectedMethodId] = useState("");

    useEffect(() => {
        if (open) {
            fetchData();
        }
    }, [open, memberId]);

    const fetchData = async () => {
        // Fetch payment methods
        const { data: methodsData } = await supabase
            .from('sola_payment_methods')
            .select('*')
            .eq('person_id', memberId)
            .eq('status', 'active');

        if (methodsData) {
            setMethods(methodsData);
            const def = methodsData.find(m => m.is_default);
            if (def) setSelectedMethodId(def.id);
            else if (methodsData.length > 0) setSelectedMethodId(methodsData[0].id);
        }

        // Fetch processor account (needed for credentials)
        // We assume one main Cardknox account for now
        const { data: procData } = await supabase
            .from('processor_accounts')
            .select('id')
            .eq('shul_id', shulId)
            .eq('is_active', true)
            .limit(1);

        if (procData) {
            setProcessors(procData);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedMethodId || !amount || !processors.length) {
            toast.error("Please fill in all fields (Payment Method, Amount)");
            return;
        }

        setLoading(true);
        try {
            const { data, error } = await supabase.functions.invoke('sola-schedules', {
                body: {
                    action: 'create',
                    shul_id: shulId,
                    person_id: memberId,
                    payment_method_id: selectedMethodId,
                    amount: parseFloat(amount),
                    interval_type: frequency,
                    interval_count: parseInt(interval),
                    next_run_date: nextRun,
                    description: description || "Recurring Donation",
                    processor_account_id: processors[0].id
                }
            });

            if (error) throw error;
            if (!data.success) throw new Error(data.error || "Failed to create schedule");

            toast.success("Schedule created successfully");
            onScheduleAdded();
            onOpenChange(false);
        } catch (error: any) {
            console.error('Error creating schedule:', error);

            let errorMessage = error.message || "Failed to create schedule";
            // Check for Supabase FunctionsHttpError body
            if ('context' in error && typeof (error as any).context.json === 'function') {
                try {
                    const errorBody = await (error as any).context.json();
                    console.error("Schedule Error Body:", errorBody);
                    if (errorBody.details) errorMessage = `Error: ${errorBody.details}`;
                    else if (errorBody.error) errorMessage = errorBody.error;
                } catch (e) {
                    console.error("Failed to parse error body:", e);
                }
            }

            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Add Recurring Schedule</DialogTitle>
                    <DialogDescription>
                        Create a new recurring payment schedule using a saved payment method.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label>Payment Method</Label>
                        {methods.length === 0 ? (
                            <div className="text-sm text-muted-foreground p-2 border rounded bg-muted/20">
                                No saved payment methods. Please add a card in the "Cards" tab first.
                            </div>
                        ) : (
                            <Select value={selectedMethodId} onValueChange={setSelectedMethodId}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select card..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {methods.map((m) => (
                                        <SelectItem key={m.id} value={m.id}>
                                            {m.brand} •••• {m.last4} {m.is_default && "(Default)"}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Amount</Label>
                            <div className="relative">
                                <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                                <Input
                                    type="number"
                                    step="0.01"
                                    className="pl-7"
                                    value={amount}
                                    onChange={e => setAmount(e.target.value)}
                                    required
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>Start Date</Label>
                            <Input
                                type="date"
                                value={nextRun}
                                onChange={e => setNextRun(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Frequency</Label>
                            <Select value={frequency} onValueChange={setFrequency}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="month">Month(s)</SelectItem>
                                    <SelectItem value="week">Week(s)</SelectItem>
                                    <SelectItem value="day">Day(s)</SelectItem>
                                    <SelectItem value="year">Year(s)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Interval</Label>
                            <Input
                                type="number"
                                min="1"
                                value={interval}
                                onChange={e => setInterval(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Description</Label>
                        <Input
                            placeholder="e.g. Monthly Dues"
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                        />
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                        <Button type="submit" disabled={loading || methods.length === 0}>
                            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Create Schedule
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
