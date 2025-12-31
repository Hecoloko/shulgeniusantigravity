import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, ShieldAlert, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from "sonner";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function PlatformAdmins() {
    const [isInviteOpen, setIsInviteOpen] = useState(false);
    const [inviteEmail, setInviteEmail] = useState("");

    const { data: admins, isLoading, refetch } = useQuery({
        queryKey: ['platform-admins'],
        queryFn: async () => {
            // Fetch users who have platform_admin role in user_roles
            const { data, error } = await supabase
                .from('user_roles')
                .select('*, users(*)')
                .eq('role', 'platform_admin');

            if (error) {
                toast.error("Failed to fetch admins");
                throw error;
            };
            return data;
        }
    });

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            // 1. Find user by email
            const { data: userData, error: userError } = await supabase
                .from('users')
                .select('id, email')
                .eq('email', inviteEmail.trim())
                .maybeSingle();

            if (userError) {
                toast.error("Error searching for user");
                console.error(userError);
                return;
            }

            if (!userData) {
                toast.error("User not found. Please ask them to sign up first.");
                return;
            }

            // 2. Check if already admin
            const { data: roleData } = await supabase
                .from('user_roles')
                .select('id')
                .eq('user_id', userData.id)
                .eq('role', 'platform_admin')
                .maybeSingle();

            if (roleData) {
                toast.info("User is already a platform admin.");
                setInviteEmail("");
                setIsInviteOpen(false);
                return;
            }

            // 3. Add platform_admin role
            const { error: insertError } = await supabase
                .from('user_roles')
                .insert({
                    user_id: userData.id,
                    role: 'platform_admin'
                });

            if (insertError) {
                toast.error("Failed to assign admin role");
                console.error(insertError);
                return;
            }

            toast.success(`Successfully granted admin access to ${inviteEmail}`);
            setInviteEmail("");
            setIsInviteOpen(false);
            refetch();

        } catch (error) {
            console.error(error);
            toast.error("An unexpected error occurred");
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-96">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-bold tracking-tight">Platform Admins</h2>
                    <p className="text-muted-foreground">
                        Manage super-users who have full access to the Platform.
                    </p>
                </div>
                <Dialog open={isInviteOpen} onOpenChange={setIsInviteOpen}>
                    <DialogTrigger asChild>
                        <Button>
                            <Plus className="mr-2 h-4 w-4" />
                            Grant Admin Access
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Grant Platform Admin Access</DialogTitle>
                            <DialogDescription>
                                Enter the email of an <strong>existing user</strong> to promote them to Platform Admin.
                                <br />
                                <span className="text-xs text-muted-foreground">They must already have an account on ShulGenius.</span>
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleInvite} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="email">User Email Address</Label>
                                <Input
                                    id="email"
                                    placeholder="user@example.com"
                                    type="email"
                                    value={inviteEmail}
                                    onChange={(e) => setInviteEmail(e.target.value)}
                                    required
                                />
                            </div>
                            <DialogFooter>
                                <Button type="submit">Grant Access</Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Administrators</CardTitle>
                    <CardDescription>
                        List of users with the 'platform_admin' role.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Admin User</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead>Added</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {admins?.map((record: any) => (
                                <TableRow key={record.id}>
                                    <TableCell className="font-medium">
                                        <div className="flex items-center gap-2">
                                            <ShieldAlert className="h-4 w-4 text-indigo-500" />
                                            {record.users?.full_name || 'Unknown'}
                                        </div>
                                    </TableCell>
                                    <TableCell>{record.users?.email}</TableCell>
                                    <TableCell>
                                        <Badge className="bg-indigo-100 text-indigo-800 hover:bg-indigo-200">
                                            Platform Owner
                                        </Badge>
                                    </TableCell>
                                    <TableCell>{new Date(record.created_at).toLocaleDateString()}</TableCell>
                                    <TableCell className="text-right">
                                        <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-700 hover:bg-red-50">
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
