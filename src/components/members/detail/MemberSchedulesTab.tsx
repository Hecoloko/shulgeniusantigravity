import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, X, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { AddScheduleDialog } from "./AddScheduleDialog";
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

interface MemberSchedulesTabProps {
    memberId: string;
    shulId: string;
}

export function MemberSchedulesTab({ memberId, shulId }: MemberSchedulesTabProps) {
    const [loading, setLoading] = useState(true);
    const [schedules, setSchedules] = useState<any[]>([]);
    const [showAddDialog, setShowAddDialog] = useState(false);
    const [cancelingId, setCancelingId] = useState<string | null>(null);
    const [processors, setProcessors] = useState<any[]>([]);

    useEffect(() => {
        fetchSchedules();
        fetchProcessors();
    }, [memberId]);

    const fetchProcessors = async () => {
        const { data } = await supabase
            .from('processor_accounts')
            .select('id')
            .eq('shul_id', shulId)
            .eq('is_active', true)
            .limit(1);
        if (data) setProcessors(data);
    };

    const fetchSchedules = async () => {
        try {
            const { data, error } = await supabase
                .from('sola_schedules')
                .select(`
          *,
          method:sola_payment_methods(brand, last4, type)
        `)
                .eq('person_id', memberId)
                .order('created_at', { ascending: false });

            if (error) throw error;
            setSchedules(data || []);
        } catch (error: any) {
            console.error('Error fetching schedules:', error);
            toast.error('Failed to load schedules');
        } finally {
            setLoading(false);
        }
    };

    const handleCancelSchedule = async (id: string) => {
        if (!processors.length) return;
        try {
            const { data, error } = await supabase.functions.invoke('sola-schedules', {
                body: {
                    action: 'cancel',
                    schedule_id: id,
                    processor_account_id: processors[0].id
                }
            });

            if (error) throw error;
            if (!data.success) throw new Error(data.error);

            toast.success("Schedule canceled");
            fetchSchedules();
        } catch (error: any) {
            console.error("Cancel error:", error);
            toast.error(error.message || "Failed to cancel schedule");
        } finally {
            setCancelingId(null);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'active': return 'bg-green-500';
            case 'paused': return 'bg-yellow-500';
            case 'canceled': return 'bg-red-500';
            case 'completed': return 'bg-gray-500';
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
                            <CardTitle>Recurring Schedules</CardTitle>
                            <CardDescription>
                                Manage automated recurring payments
                            </CardDescription>
                        </div>
                        <Button onClick={() => setShowAddDialog(true)}>
                            <Plus className="h-4 w-4 mr-2" />
                            Add Schedule
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    {schedules.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Description</TableHead>
                                    <TableHead>Amount</TableHead>
                                    <TableHead>Interval</TableHead>
                                    <TableHead>Next Run</TableHead>
                                    <TableHead>Method</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {schedules.map((sch) => (
                                    <TableRow key={sch.id}>
                                        <TableCell className="font-medium">{sch.description}</TableCell>
                                        <TableCell>${sch.amount.toFixed(2)}</TableCell>
                                        <TableCell className="capitalize">{sch.interval_count} {sch.interval_type}(s)</TableCell>
                                        <TableCell>{sch.next_run_date ? format(new Date(sch.next_run_date), 'MMM dd, yyyy') : '-'}</TableCell>
                                        <TableCell>
                                            {sch.method ? (
                                                <div className="flex items-center gap-1">
                                                    <span className="capitalize">{sch.method.brand}</span>
                                                    <span className="font-mono">•••• {sch.method.last4}</span>
                                                </div>
                                            ) : '-'}
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={getStatusColor(sch.status)}>
                                                {sch.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            {sch.status === 'active' && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => setCancelingId(sch.id)}
                                                    title="Cancel Schedule"
                                                >
                                                    <X className="h-4 w-4 text-destructive" />
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    ) : (
                        <div className="text-center py-12">
                            <CalendarClock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                            <h3 className="text-lg font-semibold mb-2">No Recurring Schedules</h3>
                            <p className="text-muted-foreground mb-4">
                                Create a recurring payment schedule for this member
                            </p>
                            <Button onClick={() => setShowAddDialog(true)}>
                                <Plus className="h-4 w-4 mr-2" />
                                Add Schedule
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            <AddScheduleDialog
                open={showAddDialog}
                onOpenChange={setShowAddDialog}
                memberId={memberId}
                shulId={shulId}
                onScheduleAdded={fetchSchedules}
            />

            <AlertDialog open={!!cancelingId} onOpenChange={() => setCancelingId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Cancel Recurring Schedule?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to cancel this schedule? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => cancelingId && handleCancelSchedule(cancelingId)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            Cancel Schedule
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
