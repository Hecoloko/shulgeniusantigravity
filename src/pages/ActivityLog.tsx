import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LogOut, Search, Loader2, X, Download, Filter, Eye, Mail, MessageSquare, Activity } from "lucide-react";
import { toast } from "sonner";
import { ColumnVisibilityDropdown, ColumnConfig } from "@/components/ui/column-visibility-dropdown";
import { exportToCSV } from "@/lib/export-utils";
import { ShulSwitcher } from "@/components/ShulSwitcher";
import { AdminNav } from "@/components/AdminNav";
import { useShulContext } from "@/contexts/ShulContext";
import { Badge } from "@/components/ui/badge";

interface ActivityItem {
  id: string;
  type: string;
  status: string;
  to_name: string | null;
  to_email?: string | null;
  to_phone?: string | null;
  subject: string | null;
  message?: string | null;
  created_at: string;
  metadata?: any;
  entity_type?: string | null;
  entity_id?: string | null;
}

const ActivityLog = () => {
  const navigate = useNavigate();
  const { activeShul, activeShulId, loading: shulLoading } = useShulContext();
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [columnConfig, setColumnConfig] = useState<ColumnConfig[]>([
    { key: 'status', label: 'Status', visible: true },
    { key: 'to', label: 'To', visible: true },
    { key: 'subject', label: 'Subject', visible: true },
    { key: 'timestamp', label: 'Date & time', visible: true },
    { key: 'type', label: 'Type', visible: true },
  ]);

  useEffect(() => {
    if (activeShulId) {
      fetchActivities();
    }
  }, [activeShulId]);

  const fetchActivities = async () => {
    if (!activeShulId) return;
    
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .eq('shul_id', activeShulId)
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw error;
      setActivities(data || []);
    } catch (error: any) {
      console.error('Error fetching activities:', error);
      toast.error('Failed to load activity log');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out successfully");
    navigate("/auth");
  };

  const toggleColumn = (key: string) => {
    setColumnConfig(prev => 
      prev.map(col => col.key === key ? { ...col, visible: !col.visible } : col)
    );
  };

  const handleExport = () => {
    const exportColumns = columnConfig
      .filter(col => col.visible)
      .map(col => ({
        key: col.key === 'to' ? 'to_name' : col.key,
        label: col.label
      }));
    
    const dataToExport = filteredActivities.map(activity => ({
      status: activity.status,
      to_name: `${activity.to_name || ''} (${activity.to_email || activity.to_phone || ''})`,
      subject: activity.subject,
      timestamp: formatDateTime(activity.created_at),
      type: activity.type
    }));
    
    exportToCSV(dataToExport, `activity-log-${new Date().toISOString().split('T')[0]}`, exportColumns);
    toast.success('Activity log exported');
  };

  const formatDateTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const isToday = date.toDateString() === now.toDateString();
    const isYesterday = date.toDateString() === yesterday.toDateString();
    
    const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    
    if (isToday) return `Today - ${timeStr}`;
    if (isYesterday) return `Yesterday - ${timeStr}`;
    return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${timeStr}`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'sent':
      case 'delivered':
        return 'bg-green-500';
      case 'pending':
        return 'bg-yellow-500';
      case 'failed':
      case 'bounced':
        return 'bg-red-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'email':
        return <Mail className="h-4 w-4" />;
      case 'sms':
        return <MessageSquare className="h-4 w-4" />;
      default:
        return <Activity className="h-4 w-4" />;
    }
  };

  const filteredActivities = activities.filter(activity => {
    const query = searchQuery.toLowerCase();
    return (
      activity.to_name?.toLowerCase().includes(query) ||
      activity.to_email?.toLowerCase().includes(query) ||
      activity.subject?.toLowerCase().includes(query)
    );
  });

  const emailActivities = filteredActivities.filter(a => a.type === 'email');
  const smsActivities = filteredActivities.filter(a => a.type === 'sms');
  const allActivities = filteredActivities;

  if (shulLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const renderActivityTable = (items: ActivityItem[], showType = false) => (
    <Card className="shadow-elegant overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            {columnConfig.find(c => c.key === 'status')?.visible && <TableHead className="w-16">Status</TableHead>}
            {showType && columnConfig.find(c => c.key === 'type')?.visible && <TableHead className="w-20">Type</TableHead>}
            {columnConfig.find(c => c.key === 'to')?.visible && <TableHead>To</TableHead>}
            {columnConfig.find(c => c.key === 'subject')?.visible && <TableHead>Subject</TableHead>}
            {columnConfig.find(c => c.key === 'timestamp')?.visible && <TableHead>Date & time</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                No activity logs found
              </TableCell>
            </TableRow>
          ) : (
            items.map((activity) => (
              <TableRow key={activity.id} className="hover:bg-muted/50">
                {columnConfig.find(c => c.key === 'status')?.visible && (
                  <TableCell>
                    <div className={`w-2.5 h-2.5 rounded-full ${getStatusColor(activity.status)}`} />
                  </TableCell>
                )}
                {showType && columnConfig.find(c => c.key === 'type')?.visible && (
                  <TableCell>
                    <Badge variant="outline" className="gap-1">
                      {getTypeIcon(activity.type)}
                      {activity.type}
                    </Badge>
                  </TableCell>
                )}
                {columnConfig.find(c => c.key === 'to')?.visible && (
                  <TableCell>
                    <div>
                      <span className="text-primary font-medium">
                        {activity.to_name || 'Unknown'}
                      </span>
                      <div className="text-xs text-muted-foreground">
                        {activity.to_email || activity.to_phone}
                      </div>
                    </div>
                  </TableCell>
                )}
                {columnConfig.find(c => c.key === 'subject')?.visible && (
                  <TableCell className="text-muted-foreground max-w-[300px] truncate">
                    {activity.subject || activity.message || '-'}
                  </TableCell>
                )}
                {columnConfig.find(c => c.key === 'timestamp')?.visible && (
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(activity.created_at)}
                  </TableCell>
                )}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Card>
  );

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Header */}
      <header className="border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <ShulSwitcher currentShulName={activeShul?.name || "Your Shul"} />
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
          <AdminNav />
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-6">
        <div className="animate-fade-in">
          <h2 className="text-3xl font-bold mb-6 text-primary">Activity Log</h2>

          <Tabs defaultValue="all" className="w-full">
            <TabsList className="mb-6 bg-transparent border-b rounded-none w-full justify-start h-auto p-0">
              <TabsTrigger 
                value="all" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                <Activity className="h-4 w-4 mr-2" />
                ALL ({allActivities.length})
              </TabsTrigger>
              <TabsTrigger 
                value="email" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                <Mail className="h-4 w-4 mr-2" />
                EMAIL ({emailActivities.length})
              </TabsTrigger>
              <TabsTrigger 
                value="texts" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                <MessageSquare className="h-4 w-4 mr-2" />
                TEXTS ({smsActivities.length})
              </TabsTrigger>
            </TabsList>

            {/* Search and Actions - shared across tabs */}
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
                {searchQuery && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="absolute right-1 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
                    onClick={() => setSearchQuery('')}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <ColumnVisibilityDropdown columns={columnConfig} onToggle={toggleColumn} />
                <Button variant="outline" size="sm" className="gap-2" onClick={handleExport}>
                  <Download className="h-4 w-4" />
                  EXPORT
                </Button>
              </div>
            </div>

            <TabsContent value="all" className="mt-0">
              {renderActivityTable(allActivities, true)}
            </TabsContent>

            <TabsContent value="email" className="mt-0">
              {renderActivityTable(emailActivities)}
            </TabsContent>

            <TabsContent value="texts" className="mt-0">
              {renderActivityTable(smsActivities)}
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
};

export default ActivityLog;