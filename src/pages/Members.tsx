import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Plus, Loader2, Users, Send, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { AddMemberDialog } from "@/components/members/AddMemberDialog";
import { MembersTable, SortConfig } from "@/components/members/MembersTable";
// import { MemberSortMenu } from "@/components/members/MemberSortMenu"; // Deleted
import { MemberColumnsMenu, ColumnId } from "@/components/members/MemberColumnsMenu";
import { BulkInviteDialog } from "@/components/members/BulkInviteDialog";

const PAGE_SIZE = 50;

const Members = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);

  // Pagination & Search State
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showBulkInviteDialog, setShowBulkInviteDialog] = useState(false);
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: "last_name", direction: "asc" });
  const [visibleColumns, setVisibleColumns] = useState<ColumnId[]>(["name", "contact", "location", "balance", "financials"]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  // Debounce Search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1); // Reset to page 1 on search
    }, 500);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  useEffect(() => {
    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate("/auth");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (user) {
      fetchMembers();
    }
  }, [user, page, debouncedSearch, sortConfig]); // Refetch when these change

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      navigate("/auth");
      return;
    }

    setUser(session.user);

    // Load user settings
    try {
      const { data: profile } = await supabase
        .from('users')
        .select('settings')
        .eq('id', session.user.id)
        .single();

      if (profile?.settings && (profile.settings as any).member_columns) {
        setVisibleColumns((profile.settings as any).member_columns);
      }
    } catch (error) {
      console.error('Error loading user settings:', error);
    }
  };

  const fetchMembers = async () => {
    setLoading(true);
    try {
      // Calculate Range
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from('people')
        .select(`
          id, member_number, created_at,
          first_name, last_name, title, gender, date_of_birth,
          email, phone, cell, mobile, sms_enabled,
          address, city, state, zip, country,
          spouse_first_name, spouse_last_name, spouse_title,
          hebrew_name, hebrew_last_name, kohen_levi_yisroel,
          company, tags_raw, notes,
          balance, last_donation, last_donation_date, last_login,
          parent_family_id
        `, { count: 'exact' });

      // Server-side Filtering
      if (debouncedSearch) {
        // Simple OR search on main fields
        // Note: Supabase 'or' syntax: "first_name.ilike.%query%,last_name.ilike.%query%..."
        const q = debouncedSearch;
        query = query.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%,cell.ilike.%${q}%`);
      }

      // Server-side Sorting
      if (sortConfig.key) {
        // Handle special cases if needed, but mostly direct mapping
        query = query.order(sortConfig.key, { ascending: sortConfig.direction === 'asc' });
      } else {
        query = query.order('last_name', { ascending: true });
      }

      // Pagination
      query = query.range(from, to);

      const { data, count, error } = await query;

      if (error) throw error;

      setMembers(data || []);
      setTotalCount(count || 0);

    } catch (error: any) {
      console.error('Error fetching members:', error);
      toast.error('Failed to load members');
    } finally {
      setLoading(false);
    }
  };

  const toggleColumn = async (id: ColumnId) => {
    const newColumns = visibleColumns.includes(id)
      ? visibleColumns.filter(col => col !== id)
      : [...visibleColumns, id];

    setVisibleColumns(newColumns);

    if (user?.id) {
      try {
        const { data: profile } = await supabase
          .from('users')
          .select('settings')
          .eq('id', user.id)
          .single();

        const currentSettings = (profile?.settings as any) || {};

        await supabase
          .from('users')
          .update({
            settings: { ...currentSettings, member_columns: newColumns }
          })
          .eq('id', user.id);

      } catch (error) {
        console.error('Error saving column preferences:', error);
      }
    }
  };

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  if (loading && !members.length) {
    return (
      <div className="min-h-screen bg-gradient-hero">
        <main className="container mx-auto px-4 py-8">
          <div className="mb-8 space-y-4">
            <Skeleton className="h-10 w-1/3 mb-6" />
            <div className="grid md:grid-cols-4 gap-4 mb-6">
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-32 w-full rounded-lg" />
            </div>
            <Skeleton className="h-24 w-full rounded-lg" />
            <div className="space-y-4 mt-8">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-hero">
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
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

          {/* Stats - Note: These now only show stats for loaded page OR we need a separate stats query if we want global stats. 
              The previous implementation filtered `members` client-side. 
              For True Scalability, stats should come from a separate RPC or `count` queries.
              For now, we will show "Total Members" from `totalCount` and hide the filtered stats to avoid confusion,
              OR we accept they are only for the current view.
              Let's show Global Total and hide specific filtered stats for this MVP step to ensure speed.
          */}
          <div className="grid md:grid-cols-4 gap-4 mb-6">
            <Card className="shadow-elegant">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total Members</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalCount}</div>
              </CardContent>
            </Card>
            {/* 
              Placeholder for future server-side stats:
              Active Families, Email Count, Phone Count would need:
              supabase.rpc('get_member_stats') 
            */}
          </div>

          {/* Search & Sort */}
          <Card className="shadow-elegant mb-6">
            <CardContent className="pt-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative w-full md:w-96">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search members by name, email, or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <MemberColumnsMenu visibleColumns={visibleColumns} onToggleColumn={toggleColumn} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bulk Actions Bar */}
          {selectedMemberIds.length > 0 && (
            <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 mb-4 flex items-center justify-between animate-in fade-in slide-in-from-top-2">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm px-2">{selectedMemberIds.length} members selected</span>
                <Button variant="outline" size="sm" onClick={() => setSelectedMemberIds([])}>
                  Clear selection
                </Button>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10" disabled>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Selected (Coming Soon)
                </Button>
              </div>
            </div>
          )}

          {/* Members Table */}
          {members.length > 0 ? (
            <>
              <MembersTable
                members={members}
                onMemberUpdated={fetchMembers}
                visibleColumns={visibleColumns}
                sortConfig={sortConfig}
                onSortChange={setSortConfig}
                selectedIds={selectedMemberIds}
                onSelectionChange={setSelectedMemberIds}
              />

              {/* Pagination Controls */}
              <div className="flex items-center justify-between mt-4 border-t pt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {((page - 1) * PAGE_SIZE) + 1} to {Math.min(page * PAGE_SIZE, totalCount)} of {totalCount} members
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1 || loading}
                  >
                    <ChevronLeft className="h-4 w-4 mr-2" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages || loading}
                  >
                    Next
                    <ChevronRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <Card className="shadow-elegant">
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">
                  {searchQuery ? "No matching members" : "No members found"}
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
        members={members} // Note: This will only invite visible members. Ideally rewrite BulkInvite to be server-side too.
      />
    </div>
  );
};

export default Members;
