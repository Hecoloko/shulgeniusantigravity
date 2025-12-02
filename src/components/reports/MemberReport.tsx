import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2, Users, Mail, Phone, MapPin } from "lucide-react";
import { toast } from "sonner";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

export function MemberReport() {
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<any[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    withEmail: 0,
    withPhone: 0,
    families: 0,
    avgBalance: 0,
  });

  useEffect(() => {
    fetchMembers();
  }, []);

  const fetchMembers = async () => {
    try {
      const { data, error } = await supabase
        .from('people')
        .select('*')
        .order('last_name', { ascending: true });

      if (error) throw error;
      
      setMembers(data || []);
      calculateStats(data || []);
    } catch (error: any) {
      console.error('Error fetching members:', error);
      toast.error('Failed to load member data');
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (data: any[]) => {
    const total = data.length;
    const withEmail = data.filter(m => m.email).length;
    const withPhone = data.filter(m => m.phone || m.mobile).length;
    const families = data.filter(m => !m.parent_family_id).length;
    const totalBalance = data.reduce((sum, m) => sum + (m.balance || 0), 0);
    const avgBalance = total > 0 ? totalBalance / total : 0;

    setStats({
      total,
      withEmail,
      withPhone,
      families,
      avgBalance,
    });
  };

  const exportToCSV = () => {
    const headers = [
      'First Name', 'Last Name', 'Email', 'Phone', 'Mobile',
      'Address', 'City', 'State', 'ZIP', 'Balance', 'Notes'
    ];

    const rows = members.map(m => [
      m.first_name || '',
      m.last_name || '',
      m.email || '',
      m.phone || '',
      m.mobile || '',
      m.address || '',
      m.city || '',
      m.state || '',
      m.zip || '',
      m.balance || 0,
      m.notes || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `members-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    
    toast.success('Member report exported successfully');
  };

  const getStateDistribution = () => {
    const stateCounts: Record<string, number> = {};
    members.forEach(m => {
      if (m.state) {
        stateCounts[m.state] = (stateCounts[m.state] || 0) + 1;
      }
    });
    return Object.entries(stateCounts)
      .map(([state, count]) => ({ state, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  };

  const getContactMethodData = () => {
    return [
      { name: 'Email', value: stats.withEmail, color: '#3b82f6' },
      { name: 'Phone', value: stats.withPhone, color: '#10b981' },
      { name: 'No Contact', value: stats.total - Math.max(stats.withEmail, stats.withPhone), color: '#6b7280' },
    ];
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  const stateData = getStateDistribution();
  const contactData = getContactMethodData();

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="h-4 w-4" />
              Total Members
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Mail className="h-4 w-4" />
              With Email
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.withEmail}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.total > 0 ? ((stats.withEmail / stats.total) * 100).toFixed(0) : 0}% coverage
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Phone className="h-4 w-4" />
              With Phone
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.withPhone}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.total > 0 ? ((stats.withPhone / stats.total) * 100).toFixed(0) : 0}% coverage
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              Active Families
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.families}</div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>Members by State</CardTitle>
            <CardDescription>Top 5 states by member count</CardDescription>
          </CardHeader>
          <CardContent>
            {stateData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={stateData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="state" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="count" fill="hsl(var(--primary))" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                No location data available
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>Contact Methods</CardTitle>
            <CardDescription>Distribution of contact information</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={contactData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={(entry) => `${entry.name}: ${entry.value}`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {contactData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Export */}
      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle>Export Data</CardTitle>
          <CardDescription>Download member data for external analysis</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={exportToCSV} className="bg-gradient-primary">
            <Download className="h-4 w-4 mr-2" />
            Export to CSV
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
