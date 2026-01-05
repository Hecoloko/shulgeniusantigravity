import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Plus, Trash2, Loader2, Ticket, Pencil, DollarSign } from "lucide-react";
import { toast } from "sonner";

interface EventTicketsManagerProps {
    eventId: string;
}

export function EventTicketsManager({ eventId }: EventTicketsManagerProps) {
    const queryClient = useQueryClient();
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingTicket, setEditingTicket] = useState<any>(null);

    const [formData, setFormData] = useState({
        name: "",
        price: 0,
        capacity: "" as any, // string for input, null for db
        limit_per_order: 10,
    });

    // Fetch Tickets
    const { data: tickets, isLoading } = useQuery({
        queryKey: ['event_tickets', eventId],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('event_tickets')
                .select('*')
                .eq('event_id', eventId)
                .order('price', { ascending: true });

            if (error) throw error;
            return data;
        }
    });

    // Mutations
    const upsertMutation = useMutation({
        mutationFn: async (data: any) => {
            const payload = {
                event_id: eventId,
                name: data.name,
                price: data.price,
                capacity: data.capacity === "" ? null : parseInt(data.capacity),
                limit_per_order: parseInt(data.limit_per_order),
            };

            if (editingTicket) {
                const { error } = await supabase.from('event_tickets').update(payload).eq('id', editingTicket.id);
                if (error) throw error;
            } else {
                const { error } = await supabase.from('event_tickets').insert(payload);
                if (error) throw error;
            }
        },
        onSuccess: () => {
            toast.success(editingTicket ? "Ticket updated" : "Ticket type created");
            setIsDialogOpen(false);
            resetForm();
            queryClient.invalidateQueries({ queryKey: ['event_tickets', eventId] });
        },
        onError: (err: any) => toast.error(err.message)
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.from('event_tickets').delete().eq('id', id);
            if (error) throw error;
        },
        onSuccess: () => {
            toast.success("Ticket deleted");
            queryClient.invalidateQueries({ queryKey: ['event_tickets', eventId] });
        },
        onError: (err: any) => toast.error("Failed to delete (may have registrations linked)")
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        upsertMutation.mutate(formData);
    };

    const handleEdit = (ticket: any) => {
        setEditingTicket(ticket);
        setFormData({
            name: ticket.name,
            price: ticket.price,
            capacity: ticket.capacity || "",
            limit_per_order: ticket.limit_per_order,
        });
        setIsDialogOpen(true);
    };

    const resetForm = () => {
        setEditingTicket(null);
        setFormData({ name: "", price: 0, capacity: "", limit_per_order: 10 });
    };

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                    <CardTitle>Ticket Types</CardTitle>
                    <CardDescription>Configure admission options for this event</CardDescription>
                </div>
                <Dialog open={isDialogOpen} onOpenChange={(open) => {
                    setIsDialogOpen(open);
                    if (!open) resetForm();
                }}>
                    <DialogTrigger asChild>
                        <Button size="sm">
                            <Plus className="mr-2 h-4 w-4" /> Add Ticket
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>{editingTicket ? "Edit Ticket" : "Add Ticket Type"}</DialogTitle>
                            <DialogDescription>Define the name and price for this ticket level.</DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="name">Ticket Name</Label>
                                <Input
                                    id="name"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="e.g. General Admission"
                                    required
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="price">Price ($)</Label>
                                    <div className="relative">
                                        <DollarSign className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            id="price"
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className="pl-8"
                                            value={formData.price}
                                            onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) })}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="capacity">Total Capacity</Label>
                                    <Input
                                        id="capacity"
                                        type="number"
                                        min="0"
                                        placeholder="Unlimited"
                                        value={formData.capacity}
                                        onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                                    />
                                    <div className="text-[10px] text-muted-foreground">Leave empty for unlimited</div>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="limit">Max Per Order</Label>
                                <Input
                                    id="limit"
                                    type="number"
                                    min="1"
                                    value={formData.limit_per_order}
                                    onChange={(e) => setFormData({ ...formData, limit_per_order: parseInt(e.target.value) })}
                                />
                            </div>
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={upsertMutation.isPending}>
                                    {upsertMutation.isPending ? <Loader2 className="animate-spin h-4 w-4" /> : "Save Ticket"}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </CardHeader>
            <CardContent>
                {isLoading ? (
                    <div className="py-4 text-center"><Loader2 className="animate-spin h-6 w-6 mx-auto text-primary" /></div>
                ) : tickets?.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground border-2 border-dashed rounded-lg">
                        <Ticket className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p>No ticket types defined yet.</p>
                        <p className="text-sm">Create "General Admission" to get started.</p>
                    </div>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Price</TableHead>
                                <TableHead>Capacity</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {tickets?.map((t: any) => (
                                <TableRow key={t.id}>
                                    <TableCell className="font-medium">{t.name}</TableCell>
                                    <TableCell>${t.price}</TableCell>
                                    <TableCell>{t.capacity || "Unlimited"}</TableCell>
                                    <TableCell className="text-right">
                                        <Button variant="ghost" size="icon" onClick={() => handleEdit(t)}>
                                            <Pencil className="h-4 w-4 text-muted-foreground" />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => {
                                            if (confirm("Are you sure? This cannot be undone.")) deleteMutation.mutate(t.id)
                                        }}>
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </CardContent>
        </Card>
    );
}
