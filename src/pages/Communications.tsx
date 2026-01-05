import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Plus, Mail, MessageSquare, Send, Clock, AlertCircle, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRequireShul } from "@/contexts/ShulContext";
import { format } from "date-fns";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

export default function Communications() {
    const { activeShulId: shulId } = useRequireShul();
    const queryClient = useQueryClient();
    const [isNewOpen, setIsNewOpen] = useState(false);
    const [viewJobId, setViewJobId] = useState<string | null>(null);

    // --- Data Fetching ---
    const { data: jobs, isLoading } = useQuery({
        queryKey: ['communication_jobs', shulId],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('communication_jobs')
                .select('*')
                .eq('shul_id', shulId)
                .order('created_at', { ascending: false });
            if (error) throw error;
            return data;
        }
    });

    // --- Mutation ---
    const createJobM = useMutation({
        mutationFn: async (formData: any) => {
            const { data, error } = await supabase.from('communication_jobs').insert({
                ...formData,
                shul_id: shulId,
                status: 'draft' // Always draft first
            }).select().single();
            if (error) throw error;
            return data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['communication_jobs'] });
            setIsNewOpen(false);
            toast.success("Draft created");
            // In a real app, we might check if 'send now' was clicked and trigger a 'send' RPC.
            // For MVP, we'll just create the record.
        }
    });

    // --- Form ---
    const NewMessageForm = () => {
        const [step, setStep] = useState(1);
        const [type, setType] = useState<"email" | "sms">("email");
        const [name, setName] = useState("");
        const [subject, setSubject] = useState("");
        const [content, setContent] = useState("");
        const [audience, setAudience] = useState("all_members");

        const handleSave = () => {
            createJobM.mutate({
                name,
                type,
                subject: type === 'email' ? subject : null,
                content,
                audience_config: { type: audience },
                status: 'scheduled', // Simulating "Send Now" usually sets to processing or scheduled
                scheduled_for: new Date().toISOString()
            });
        };

        return (
            <div className="space-y-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                    <div
                        className={`border rounded-lg p-4 cursor-pointer hover:bg-muted ${type === 'email' ? 'border-primary bg-primary/5' : ''}`}
                        onClick={() => setType('email')}
                    >
                        <Mail className="mb-2 h-6 w-6" />
                        <div className="font-semibold">Email Blast</div>
                    </div>
                    <div
                        className={`border rounded-lg p-4 cursor-pointer hover:bg-muted ${type === 'sms' ? 'border-primary bg-primary/5' : ''}`}
                        onClick={() => setType('sms')}
                    >
                        <MessageSquare className="mb-2 h-6 w-6" />
                        <div className="font-semibold">SMS Campaign</div>
                    </div>
                </div>

                <div className="space-y-2">
                    <Label>Internal Campaign Name</Label>
                    <Input placeholder="e.g. Purim Announcement" value={name} onChange={e => setName(e.target.value)} />
                </div>

                <div className="space-y-2">
                    <Label>Audience</Label>
                    <Select value={audience} onValueChange={setAudience}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all_members">All Members</SelectItem>
                            <SelectItem value="board">Board Members Only</SelectItem>
                            <SelectItem value="active_last_year">Active in Last Year</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {type === 'email' && (
                    <div className="space-y-2">
                        <Label>Subject Line</Label>
                        <Input placeholder="Subject" value={subject} onChange={e => setSubject(e.target.value)} />
                    </div>
                )}

                <div className="space-y-2">
                    <Label>Message Content</Label>
                    <Textarea
                        className="min-h-[150px]"
                        placeholder="Write your message here..."
                        value={content}
                        onChange={e => setContent(e.target.value)}
                    />
                    {type === 'sms' && <p className="text-xs text-muted-foreground">{content.length} characters</p>}
                </div>

                <Button onClick={handleSave} className="w-full" disabled={!name || !content || (type === 'email' && !subject)}>
                    <Send className="mr-2 h-4 w-4" /> Send Message
                </Button>
            </div>
        )
    };

    return (
        <div className="space-y-6 container mx-auto p-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Communications</h1>
                    <p className="text-muted-foreground">Send bulk emails and SMS to your community.</p>
                </div>
                <Dialog open={isNewOpen} onOpenChange={setIsNewOpen}>
                    <DialogTrigger asChild>
                        <Button><Plus className="mr-2 h-4 w-4" /> New Message</Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-xl">
                        <DialogHeader><DialogTitle>Create New Campaign</DialogTitle></DialogHeader>
                        <NewMessageForm />
                    </DialogContent>
                </Dialog>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Emails Sent</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-bold">1,234</div><p className="text-xs text-muted-foreground">+12% from last month</p></CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">SMS Sent</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-bold">56</div><p className="text-xs text-muted-foreground">+4% from last month</p></CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Avg. Open Rate</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-bold">48%</div><p className="text-xs text-muted-foreground">High engagement</p></CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Recent Campaigns</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-muted text-muted-foreground">
                                <tr>
                                    <th className="p-3">Date</th>
                                    <th className="p-3">Name</th>
                                    <th className="p-3">Type</th>
                                    <th className="p-3">Audience</th>
                                    <th className="p-3">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {jobs?.length === 0 && <tr><td colSpan={5} className="p-4 text-center">No campaigns found</td></tr>}
                                {jobs?.map((job: any) => (
                                    <tr key={job.id} className="hover:bg-muted/50">
                                        <td className="p-3">{format(new Date(job.created_at), "MMM d, h:mm a")}</td>
                                        <td className="p-3 font-medium">{job.name}</td>
                                        <td className="p-3">
                                            <div className="flex items-center gap-2">
                                                {job.type === 'email' ? <Mail className="h-4 w-4 text-blue-500" /> : <MessageSquare className="h-4 w-4 text-green-500" />}
                                                <span className="capitalize">{job.type}</span>
                                            </div>
                                        </td>
                                        <td className="p-3 capitalize">{job.audience_config?.type?.replace('_', ' ')}</td>
                                        <td className="p-3">
                                            <Badge variant={job.status === 'completed' ? 'default' : (job.status === 'failed' ? 'destructive' : 'secondary')}>
                                                {job.status}
                                            </Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
