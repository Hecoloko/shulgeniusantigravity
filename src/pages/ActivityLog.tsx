import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Building2, LogOut, Search, Loader2, Users, CreditCard, BarChart3, DollarSign, Settings, X, Download, Filter, Columns3, Eye, Mail, MessageSquare, Activity } from "lucide-react";
import { toast } from "sonner";
import { ColumnVisibilityDropdown, ColumnConfig } from "@/components/ui/column-visibility-dropdown";
import { exportToCSV } from "@/lib/export-utils";

interface ActivityItem {
  id: string;
  type: 'email' | 'sms';
  status: 'sent' | 'pending' | 'failed';
  to_name: string;
  to_email?: string;
  to_phone?: string;
  subject: string;
  timestamp: string;
  has_attachment?: boolean;
}

const ActivityLog = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [columnConfig, setColumnConfig] = useState<ColumnConfig[]>([
    { key: 'status', label: 'Status', visible: true },
    { key: 'to', label: 'To', visible: true },
    { key: 'subject', label: 'Subject', visible: true },
    { key: 'timestamp', label: 'Date & time', visible: true },
    { key: 'attachment', label: 'Attachment', visible: true },
  ]);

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
    // For now, create mock activity data since we don't have an activity_log table yet
    generateMockActivities();
    setLoading(false);
  };

  const generateMockActivities = () => {
    // This would be replaced with actual database fetch when activity_log table is created
    const mockData: ActivityItem[] = [
      { id: '1', type: 'email', status: 'sent', to_name: 'Eitan Rubin', to_email: 'office@realstarholdings.com', subject: 'Thank you for your donation to Khal South Dexter Park', timestamp: new Date().toISOString(), has_attachment: true },
      { id: '2', type: 'email', status: 'sent', to_name: 'Efraim Quinn', to_email: 'efraimquinn@gmail.com', subject: 'Thank you for your donation to Khal South Dexter Park', timestamp: new Date().toISOString(), has_attachment: true },
      { id: '3', type: 'email', status: 'sent', to_name: 'Yerachmiel Sodden', to_email: 'ydsodden@gmail.com', subject: 'Thank you for your donation to Khal South Dexter Park', timestamp: new Date(Date.now() - 3600000).toISOString(), has_attachment: false },
      { id: '4', type: 'email', status: 'sent', to_name: 'Herschel Friedman', to_email: 'hfriedman@easthavencares.com', subject: 'Thank you for your donation to Khal South Dexter Park', timestamp: new Date(Date.now() - 86400000).toISOString(), has_attachment: true },
      { id: '5', type: 'sms', status: 'sent', to_name: 'Yitzy Fromovitz', to_phone: '+1234567890', subject: 'Your invoice is ready', timestamp: new Date(Date.now() - 172800000).toISOString() },
      { id: '6', type: 'email', status: 'pending', to_name: 'Shmaya Adams', to_email: 'noemail@email.com', subject: 'Thank you for your donation to Khal South Dexter Park', timestamp: new Date(Date.now() - 172800000).toISOString() },
      { id: '7', type: 'sms', status: 'failed', to_name: 'Chaim Moshe Gottesman', to_phone: '+1234567890', subject: 'Payment reminder', timestamp: new Date(Date.now() - 172800000).toISOString() },
    ];
    setActivities(mockData);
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
      to_name: `${activity.to_name} (${activity.to_email || activity.to_phone})`,
      subject: activity.subject,
      timestamp: formatDateTime(activity.timestamp),
      attachment: activity.has_attachment ? 'Yes' : 'No'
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
    return `${date.toLocaleDateString('en-US', { weekday: 'long' })} - ${timeStr}`;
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
                <p className="text-sm text-muted-foreground">Activity Log</p>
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
            <Button variant="ghost" onClick={() => navigate("/members")}>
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
            <Button variant="ghost" onClick={() => navigate("/activity-log")} className="font-semibold">
              <Activity className="h-4 w-4 mr-2" />
              Activity Log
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
      <main className="container mx-auto px-4 py-6">
        <div className="animate-fade-in">
          <h2 className="text-3xl font-bold mb-6 text-primary">Activity log</h2>

          <Tabs defaultValue="email" className="w-full">
            <TabsList className="mb-6 bg-transparent border-b rounded-none w-full justify-start h-auto p-0">
              <TabsTrigger 
                value="email" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                <Mail className="h-4 w-4 mr-2" />
                EMAIL
              </TabsTrigger>
              <TabsTrigger 
                value="texts" 
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-6 py-3"
              >
                <MessageSquare className="h-4 w-4 mr-2" />
                TEXTS
              </TabsTrigger>
            </TabsList>

            <TabsContent value="email" className="mt-0">
              {/* Search and Actions */}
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
                  <Button variant="outline" size="sm" className="gap-2">
                    <Filter className="h-4 w-4" />
                    FILTER
                  </Button>
                  <Button variant="outline" size="sm" className="gap-2" onClick={handleExport}>
                    <Download className="h-4 w-4" />
                    EXPORT
                  </Button>
                </div>
              </div>

              <Card className="shadow-elegant overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {columnConfig.find(c => c.key === 'status')?.visible && <TableHead className="w-16">Status</TableHead>}
                      {columnConfig.find(c => c.key === 'to')?.visible && <TableHead>To</TableHead>}
                      {columnConfig.find(c => c.key === 'subject')?.visible && <TableHead>Subject</TableHead>}
                      {columnConfig.find(c => c.key === 'timestamp')?.visible && <TableHead>Date & time</TableHead>}
                      {columnConfig.find(c => c.key === 'attachment')?.visible && <TableHead className="w-24">Attachment</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {emailActivities.map((activity) => (
                      <TableRow key={activity.id} className="hover:bg-muted/50">
                        {columnConfig.find(c => c.key === 'status')?.visible && (
                          <TableCell>
                            <div className={`w-2.5 h-2.5 rounded-full ${
                              activity.status === 'sent' ? 'bg-green-500' :
                              activity.status === 'pending' ? 'bg-yellow-500' : 'bg-red-500'
                            }`} />
                          </TableCell>
                        )}
                        {columnConfig.find(c => c.key === 'to')?.visible && (
                          <TableCell>
                            <div>
                              <button className="text-primary hover:underline font-medium">
                                {activity.to_name}
                              </button>
                              <div className="text-xs text-muted-foreground">{activity.to_email}</div>
                            </div>
                          </TableCell>
                        )}
                        {columnConfig.find(c => c.key === 'subject')?.visible && (
                          <TableCell className="text-muted-foreground">{activity.subject}</TableCell>
                        )}
                        {columnConfig.find(c => c.key === 'timestamp')?.visible && (
                          <TableCell className="text-muted-foreground">{formatDateTime(activity.timestamp)}</TableCell>
                        )}
                        {columnConfig.find(c => c.key === 'attachment')?.visible && (
                          <TableCell>
                            {activity.has_attachment && <Eye className="h-4 w-4 text-muted-foreground" />}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </TabsContent>

            <TabsContent value="texts" className="mt-0">
              {/* Same Search and Actions */}
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <ColumnVisibilityDropdown columns={columnConfig} onToggle={toggleColumn} />
                  <Button variant="outline" size="sm" className="gap-2">
                    <Filter className="h-4 w-4" />
                    FILTER
                  </Button>
                  <Button variant="outline" size="sm" className="gap-2" onClick={handleExport}>
                    <Download className="h-4 w-4" />
                    EXPORT
                  </Button>
                </div>
              </div>

              <Card className="shadow-elegant overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {columnConfig.find(c => c.key === 'status')?.visible && <TableHead className="w-16">Status</TableHead>}
                      {columnConfig.find(c => c.key === 'to')?.visible && <TableHead>To</TableHead>}
                      {columnConfig.find(c => c.key === 'subject')?.visible && <TableHead>Message</TableHead>}
                      {columnConfig.find(c => c.key === 'timestamp')?.visible && <TableHead>Date & time</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {smsActivities.map((activity) => (
                      <TableRow key={activity.id} className="hover:bg-muted/50">
                        {columnConfig.find(c => c.key === 'status')?.visible && (
                          <TableCell>
                            <div className={`w-2.5 h-2.5 rounded-full ${
                              activity.status === 'sent' ? 'bg-green-500' :
                              activity.status === 'pending' ? 'bg-yellow-500' : 'bg-red-500'
                            }`} />
                          </TableCell>
                        )}
                        {columnConfig.find(c => c.key === 'to')?.visible && (
                          <TableCell>
                            <div>
                              <button className="text-primary hover:underline font-medium">
                                {activity.to_name}
                              </button>
                              <div className="text-xs text-muted-foreground">{activity.to_phone}</div>
                            </div>
                          </TableCell>
                        )}
                        {columnConfig.find(c => c.key === 'subject')?.visible && (
                          <TableCell className="text-muted-foreground">{activity.subject}</TableCell>
                        )}
                        {columnConfig.find(c => c.key === 'timestamp')?.visible && (
                          <TableCell className="text-muted-foreground">{formatDateTime(activity.timestamp)}</TableCell>
                        )}
                      </TableRow>
                    ))}
                    {smsActivities.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                          No text messages found
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
};

export default ActivityLog;
