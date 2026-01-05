import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Building2, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRequireShul } from "@/contexts/ShulContext";
import { format } from "date-fns";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export default function AccountsPayable() {
    const { activeShulId: shulId } = useRequireShul();
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState("bills");
    const [isVendorMapOpen, setIsVendorModalOpen] = useState(false);
    const [isBillModalOpen, setIsBillModalOpen] = useState(false);

    // --- Data Fetching ---
    const { data: vendors, isLoading: vendorsLoading } = useQuery({
        queryKey: ['vendors', shulId],
        queryFn: async () => {
            const { data, error } = await supabase.from('vendors').select('*').eq('shul_id', shulId).order('name');
            if (error) throw error;
            return data;
        }
    });

    const { data: bills, isLoading: billsLoading } = useQuery({
        queryKey: ['bills', shulId],
        queryFn: async () => {
            // Need to join vendors for display
            const { data, error } = await supabase
                .from('bills')
                .select('*, vendors(name)')
                .eq('shul_id', shulId)
                .order('due_date', { ascending: true }); // Urgent first
            if (error) throw error;
            return data;
        }
    });

    // --- Mutations ---
    const createVendorM = useMutation({
        mutationFn: async (formData: any) => {
            const { error } = await supabase.from('vendors').insert({ ...formData, shul_id: shulId });
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['vendors'] });
            setIsVendorModalOpen(false);
            toast.success("Vendor added");
        }
    });

    const createBillM = useMutation({
        mutationFn: async (formData: any) => {
            const { error } = await supabase.from('bills').insert({ ...formData, shul_id: shulId });
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['bills'] });
            setIsBillModalOpen(false);
            toast.success("Bill created");
        }
    });

    // --- Forms ---
    const VendorForm = () => {
        const [name, setName] = useState("");
        const [email, setEmail] = useState("");
        return (
            <div className="space-y-4 py-4">
                <div className="space-y-2"><Label>Vendor Name</Label><Input value={name} onChange={e => setName(e.target.value)} /></div>
                <div className="space-y-2"><Label>Email</Label><Input value={email} onChange={e => setEmail(e.target.value)} /></div>
                <Button onClick={() => createVendorM.mutate({ name, email })} className="w-full">Save Vendor</Button>
            </div>
        )
    };

    const BillForm = () => {
        const [vendorId, setVendorId] = useState("");
        const [amount, setAmount] = useState("");
        const [billNumber, setBillNumber] = useState("");
        const [dueDate, setDueDate] = useState("");

        return (
            <div className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label>Vendor</Label>
                    <Select value={vendorId} onValueChange={setVendorId}>
                        <SelectTrigger><SelectValue placeholder="Select Vendor" /></SelectTrigger>
                        <SelectContent>
                            {vendors?.map((v: any) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2"><Label>Amount</Label><Input type="number" value={amount} onChange={e => setAmount(e.target.value)} /></div>
                    <div className="space-y-2"><Label>Due Date</Label><Input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></div>
                </div>
                <div className="space-y-2"><Label>Bill # / Reference</Label><Input value={billNumber} onChange={e => setBillNumber(e.target.value)} /></div>

                <Button
                    onClick={() => createBillM.mutate({
                        vendor_id: vendorId,
                        amount: parseFloat(amount),
                        due_date: dueDate || null,
                        bill_number: billNumber,
                        status: 'draft'
                    })}
                    className="w-full"
                    disabled={!vendorId || !amount}
                >
                    Create Bill
                </Button>
            </div>
        )
    }

    // KPI
    const totalUnpaid = bills?.filter((b: any) => b.status !== 'paid').reduce((acc: number, b: any) => acc + (b.amount || 0), 0) || 0;
    const totalOverdue = bills?.filter((b: any) => b.status !== 'paid' && new Date(b.due_date) < new Date()).reduce((acc: number, b: any) => acc + (b.amount || 0), 0) || 0;

    return (
        <div className="space-y-6 container mx-auto p-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Accounts Payable</h1>
                    <p className="text-muted-foreground">Manage vendors and bills.</p>
                </div>
                <div className="flex gap-2">
                    <Dialog open={isBillModalOpen} onOpenChange={setIsBillModalOpen}>
                        <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" /> New Bill</Button></DialogTrigger>
                        <DialogContent><DialogHeader><DialogTitle>Record New Bill</DialogTitle></DialogHeader><BillForm /></DialogContent>
                    </Dialog>
                </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Outstanding Bills</CardTitle>
                        <FileText className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">${totalUnpaid.toLocaleString()}</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Overdue Amount</CardTitle>
                        <AlertCircle className="h-4 w-4 text-destructive" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-destructive">${totalOverdue.toLocaleString()}</div>
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="bills" onValueChange={setActiveTab}>
                <TabsList>
                    <TabsTrigger value="bills" className="w-[100px]">Bills</TabsTrigger>
                    <TabsTrigger value="vendors" className="w-[100px]">Vendors</TabsTrigger>
                </TabsList>

                <TabsContent value="bills" className="space-y-4">
                    <Card>
                        <CardHeader><CardTitle>All Bills</CardTitle></CardHeader>
                        <CardContent>
                            <div className="rounded-md border">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-muted text-muted-foreground">
                                        <tr>
                                            <th className="p-3">Due Date</th>
                                            <th className="p-3">Vendor</th>
                                            <th className="p-3">Ref #</th>
                                            <th className="p-3">Amount</th>
                                            <th className="p-3">Status</th>
                                            <th className="p-3">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {bills?.length === 0 && <tr><td colSpan={6} className="p-4 text-center">No bills found</td></tr>}
                                        {bills?.map((bill: any) => (
                                            <tr key={bill.id} className="hover:bg-muted/50">
                                                <td className="p-3">{bill.due_date ? format(new Date(bill.due_date), "MMM d") : "-"}</td>
                                                <td className="p-3 font-medium">{bill.vendors?.name}</td>
                                                <td className="p-3">{bill.bill_number}</td>
                                                <td className="p-3 font-semibold">${bill.amount?.toFixed(2)}</td>
                                                <td className="p-3">
                                                    <Badge variant={bill.status === 'paid' ? 'default' : (new Date(bill.due_date) < new Date() ? 'destructive' : 'secondary')}>
                                                        {bill.status}
                                                    </Badge>
                                                </td>
                                                <td className="p-3">
                                                    {/* For MVP, action placeholders */}
                                                    {bill.status !== 'paid' && <Button size="sm" variant="ghost">Pay</Button>}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="vendors" className="space-y-4">
                    <div className="flex justify-end">
                        <Dialog open={isVendorMapOpen} onOpenChange={setIsVendorModalOpen}>
                            <DialogTrigger asChild><Button variant="outline"><Plus className="mr-2 h-4 w-4" /> Add Vendor</Button></DialogTrigger>
                            <DialogContent><DialogHeader><DialogTitle>New Vendor</DialogTitle></DialogHeader><VendorForm /></DialogContent>
                        </Dialog>
                    </div>
                    <Card>
                        <CardHeader><CardTitle>Vendor List</CardTitle></CardHeader>
                        <CardContent>
                            <div className="rounded-md border">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-muted text-muted-foreground">
                                        <tr>
                                            <th className="p-3">Name</th>
                                            <th className="p-3">Email</th>
                                            <th className="p-3">Balance</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {vendors?.length === 0 && <tr><td colSpan={3} className="p-4 text-center">No vendors found</td></tr>}
                                        {vendors?.map((v: any) => (
                                            <tr key={v.id} className="hover:bg-muted/50">
                                                <td className="p-3 font-medium">{v.name}</td>
                                                <td className="p-3">{v.email || "-"}</td>
                                                <td className="p-3">-</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
