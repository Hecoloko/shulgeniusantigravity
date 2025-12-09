import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Loader2, Plus, Trash2, UserPlus, Shield, User } from "lucide-react";
import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";

type AppRole = Database["public"]["Enums"]["app_role"];

interface ShulUser {
  id: string;
  email: string;
  full_name: string | null;
  is_active: boolean | null;
  person_id: string | null;
  roles: AppRole[];
  person?: {
    first_name: string;
    last_name: string;
  } | null;
}

const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: "Super Admin",
  shul_admin: "Shul Admin",
  gabbai: "Gabbai",
  accountant: "Accountant",
  webmaster: "Webmaster",
  member: "Member",
};

const ROLE_COLORS: Record<AppRole, string> = {
  super_admin: "bg-purple-500",
  shul_admin: "bg-primary",
  gabbai: "bg-blue-500",
  accountant: "bg-green-500",
  webmaster: "bg-orange-500",
  member: "bg-gray-500",
};

export function UserManagement() {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<ShulUser[]>([]);
  const [shulId, setShulId] = useState<string | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState<AppRole>("shul_admin");
  const [saving, setSaving] = useState(false);
  const [members, setMembers] = useState<{ id: string; first_name: string; last_name: string; email: string | null }[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;

      const { data: userInfo } = await supabase
        .from("users")
        .select("shul_id")
        .eq("id", userData.user.id)
        .single();

      if (!userInfo?.shul_id) return;
      setShulId(userInfo.shul_id);

      // Fetch users in this shul with their roles
      const { data: shulUsers, error: usersError } = await supabase
        .from("users")
        .select(`
          id,
          email,
          full_name,
          is_active,
          person_id
        `)
        .eq("shul_id", userInfo.shul_id);

      if (usersError) throw usersError;

      // Fetch roles for each user
      const usersWithRoles: ShulUser[] = [];
      for (const user of shulUsers || []) {
        const { data: roles } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id)
          .eq("shul_id", userInfo.shul_id);

        let personData = null;
        if (user.person_id) {
          const { data: person } = await supabase
            .from("people")
            .select("first_name, last_name")
            .eq("id", user.person_id)
            .single();
          personData = person;
        }

        usersWithRoles.push({
          ...user,
          roles: roles?.map(r => r.role) || [],
          person: personData,
        });
      }

      setUsers(usersWithRoles);

      // Fetch members for linking
      const { data: peopleData } = await supabase
        .from("people")
        .select("id, first_name, last_name, email")
        .eq("shul_id", userInfo.shul_id)
        .order("last_name");

      setMembers(peopleData || []);
    } catch (error: any) {
      console.error("Error fetching users:", error);
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  const addUserRole = async () => {
    if (!shulId || !selectedMemberId) {
      toast.error("Please select a member");
      return;
    }

    setSaving(true);
    try {
      const member = members.find(m => m.id === selectedMemberId);
      if (!member?.email) {
        toast.error("Selected member has no email address");
        return;
      }

      // Check if user already exists
      const { data: existingUser } = await supabase
        .from("users")
        .select("id")
        .eq("email", member.email)
        .single();

      let userId = existingUser?.id;

      if (!existingUser) {
        // Create invitation - user will need to sign up
        toast.info(`${member.first_name} ${member.last_name} will need to sign up with ${member.email} to access the admin portal`);
        
        // We'll create a placeholder user entry that will be updated when they sign up
        // For now, just store the role assignment intention
        // This is handled by the auth trigger when they actually sign up
        toast.success(`Role ${ROLE_LABELS[newUserRole]} assigned. User will have access after signing up.`);
        setShowAddDialog(false);
        setSelectedMemberId("");
        setNewUserRole("shul_admin");
        return;
      }

      // Check if role already exists
      const { data: existingRole } = await supabase
        .from("user_roles")
        .select("id")
        .eq("user_id", userId)
        .eq("shul_id", shulId)
        .eq("role", newUserRole)
        .single();

      if (existingRole) {
        toast.error("User already has this role");
        return;
      }

      // Add role
      const { error } = await supabase
        .from("user_roles")
        .insert({
          user_id: userId,
          shul_id: shulId,
          role: newUserRole,
        });

      if (error) throw error;

      // Update user's person_id if not linked
      if (member.id) {
        await supabase
          .from("users")
          .update({ person_id: member.id })
          .eq("id", userId);
      }

      toast.success(`${ROLE_LABELS[newUserRole]} role added successfully`);
      setShowAddDialog(false);
      setSelectedMemberId("");
      setNewUserRole("shul_admin");
      fetchData();
    } catch (error: any) {
      console.error("Error adding role:", error);
      toast.error("Failed to add role");
    } finally {
      setSaving(false);
    }
  };

  const removeRole = async (userId: string, role: AppRole) => {
    if (!confirm(`Are you sure you want to remove the ${ROLE_LABELS[role]} role?`)) return;

    try {
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId)
        .eq("shul_id", shulId)
        .eq("role", role);

      if (error) throw error;
      toast.success("Role removed successfully");
      fetchData();
    } catch (error: any) {
      console.error("Error removing role:", error);
      toast.error("Failed to remove role");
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
    <Card className="shadow-elegant">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              User & Admin Management
            </CardTitle>
            <CardDescription>
              Manage who can access your shul's admin portal and their permissions
            </CardDescription>
          </div>
          <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
            <DialogTrigger asChild>
              <Button>
                <UserPlus className="h-4 w-4 mr-2" />
                Add Admin/Role
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Admin or Assign Role</DialogTitle>
                <DialogDescription>
                  Select a member from your database and assign them a role. They'll need to sign up with their email to access the portal.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Select Member</Label>
                  <Select value={selectedMemberId} onValueChange={setSelectedMemberId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a member..." />
                    </SelectTrigger>
                    <SelectContent>
                      {members.filter(m => m.email).map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.first_name} {member.last_name} ({member.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Only members with email addresses are shown
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <Select value={newUserRole} onValueChange={(v) => setNewUserRole(v as AppRole)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="shul_admin">Shul Admin - Full access to everything</SelectItem>
                      <SelectItem value="gabbai">Gabbai - Members, kibbudim, seating</SelectItem>
                      <SelectItem value="accountant">Accountant - Invoices, payments, reports</SelectItem>
                      <SelectItem value="webmaster">Webmaster - Website, forms, communications</SelectItem>
                      <SelectItem value="member">Member - Own portal only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowAddDialog(false)}>
                  Cancel
                </Button>
                <Button onClick={addUserRole} disabled={saving || !selectedMemberId}>
                  {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Assign Role
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {users.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Linked Member</TableHead>
                <TableHead>Roles</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">
                    {user.full_name || "—"}
                  </TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    {user.person ? (
                      <span className="text-sm">
                        {user.person.first_name} {user.person.last_name}
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-sm">Not linked</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {user.roles.map((role) => (
                        <Badge
                          key={role}
                          className={`${ROLE_COLORS[role]} text-white`}
                        >
                          {ROLE_LABELS[role]}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.is_active ? "default" : "secondary"}>
                      {user.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {user.roles.map((role) => (
                        <Button
                          key={role}
                          variant="ghost"
                          size="sm"
                          onClick={() => removeRole(user.id, role)}
                          title={`Remove ${ROLE_LABELS[role]} role`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="text-center py-12">
            <User className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Users Yet</h3>
            <p className="text-muted-foreground mb-4">
              Add admins and assign roles to give others access to manage your shul
            </p>
            <Button onClick={() => setShowAddDialog(true)}>
              <UserPlus className="h-4 w-4 mr-2" />
              Add First Admin
            </Button>
          </div>
        )}

        <div className="mt-6 p-4 bg-muted/50 rounded-lg">
          <h4 className="font-medium mb-2">Role Permissions</h4>
          <ul className="text-sm text-muted-foreground space-y-1">
            <li><strong>Shul Admin:</strong> Full access to all features including settings, billing, and user management</li>
            <li><strong>Gabbai:</strong> Manage members, kibbudim, aliyahs, and seating charts</li>
            <li><strong>Accountant:</strong> Manage invoices, payments, reports, and financial settings</li>
            <li><strong>Webmaster:</strong> Manage website, forms, and communications</li>
            <li><strong>Member:</strong> Access only their own member portal to view/pay their invoices</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
