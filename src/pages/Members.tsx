import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Building2, LogOut, Search, Plus, Loader2, Users, CreditCard, BarChart3, DollarSign, Settings, Send } from "lucide-react";
import { toast } from "sonner";
import { AddMemberDialog } from "@/components/members/AddMemberDialog";
import { MembersTable } from "@/components/members/MembersTable";
import { BulkInviteDialog } from "@/components/members/BulkInviteDialog";

const Members = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showBulkInviteDialog, setShowBulkInviteDialog] = useState(false);

  useEffect(() => {
    checkAuth();
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate("/auth");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
      navigate("/auth");
      return;
    }

    setUser(session.user);
    await fetchMembers();
    setLoading(false);
  };

  const fetchMembers = async () => {
    try {
      const { data, error } = await supabase
        .from('people')
        .select('id, first_name, last_name, email, phone, mobile, city, state, hebrew_name, balance, parent_family_id')
        .order('last_name', { ascending: true });

      if (error) throw error;
      console.log('Fetched members with balances:', data?.slice(0, 3));
      setMembers(data || []);
    } catch (error: any) {
      console.error('Error fetching members:', error);
      toast.error('Failed to load members');
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out successfully");
    navigate("/auth");
  };

  const filteredMembers = members.filter(member => {
    const query = searchQuery.toLowerCase();
    return (
      member.first_name?.toLowerCase().includes(query) ||
      member.last_name?.toLowerCase().includes(query) ||
      member.email?.toLowerCase().includes(query) ||
      member.phone?.toLowerCase().includes(query)
    );
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const shulName = user?.user_metadata?.shul_name || "Your Shul";

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Header */}
      <header className="border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-gradient-primary flex items-center justify-center">
                <Building2 className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-primary">{shulName}</h1>
                <p className="text-sm text-muted-foreground">Members Management</p>
              </div>
            </div>
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
          
          {/* Navigation Menu */}
          <nav className="flex gap-2 overflow-x-auto">
            <Button variant="ghost" onClick={() => navigate("/dashboard")}>
              Dashboard
            </Button>
            <Button variant="ghost" onClick={() => navigate("/members")} className="font-semibold">
              <Users className="h-4 w-4 mr-2" />
              Members
            </Button>
            <Button variant="ghost" onClick={() => navigate("/invoices")}>
              <CreditCard className="h-4 w-4 mr-2" />
              Invoices
            </Button>
            <Button variant="ghost" onClick={() => navigate("/campaigns")}>
              <DollarSign className="h-4 w-4 mr-2" />
              Campaigns
            </Button>
            <Button variant="ghost" onClick={() => navigate("/reports")}>
              <BarChart3 className="h-4 w-4 mr-2" />
              Reports
            </Button>
            <Button variant="ghost" onClick={() => navigate("/settings")}>
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8 animate-fade-in">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-3xl font-bold mb-2">Members</h2>
              <p className="text-muted-foreground">Manage your congregation members and their information</p>
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline"
                onClick={() => setShowBulkInviteDialog(true)}
              >
                <Send className="h-4 w-4 mr-2" />
                Send Portal Invites
              </Button>
              <Button 
                className="bg-gradient-primary shadow-elegant hover:shadow-glow transition-all"
                onClick={() => setShowAddDialog(true)}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Member
              </Button>
            </div>
          </div>

          {/* Stats */}
          <div className="grid md:grid-cols-4 gap-4 mb-6">
            <Card className="shadow-elegant">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total Members</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{members.length}</div>
              </CardContent>
            </Card>
            <Card className="shadow-elegant">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">Active Families</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {members.filter(m => !m.parent_family_id).length}
                </div>
              </CardContent>
            </Card>
            <Card className="shadow-elegant">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">With Email</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {members.filter(m => m.email).length}
                </div>
              </CardContent>
            </Card>
            <Card className="shadow-elegant">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">With Phone</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {members.filter(m => m.phone || m.mobile).length}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Search */}
          <Card className="shadow-elegant mb-6">
            <CardContent className="pt-6">
              <div className="flex items-center gap-2">
                <Search className="h-5 w-5 text-muted-foreground" />
                <Input
                  placeholder="Search members by name, email, or phone..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1"
                />
              </div>
            </CardContent>
          </Card>

          {/* Members Table */}
          {filteredMembers.length > 0 ? (
            <MembersTable members={filteredMembers} onMemberUpdated={fetchMembers} />
          ) : (
            <Card className="shadow-elegant">
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">
                  {searchQuery ? "No members found" : "No members yet"}
                </h3>
                <p className="text-muted-foreground text-center mb-4">
                  {searchQuery 
                    ? "Try adjusting your search criteria" 
                    : "Get started by adding your first member"}
                </p>
                {!searchQuery && (
                  <Button onClick={() => setShowAddDialog(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Your First Member
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </main>

      <AddMemberDialog 
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
        onMemberAdded={fetchMembers}
      />

      <BulkInviteDialog
        open={showBulkInviteDialog}
        onOpenChange={setShowBulkInviteDialog}
        members={members}
      />
    </div>
  );
};

export default Members;
