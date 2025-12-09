import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2, Users, CreditCard, Calendar, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { exportToCSV } from "@/lib/export-utils";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";

export function SubscriptionReport() {
  const [loading, setLoading] = useState(true);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [stats, setStats] = useState({
    totalActive: 0,
    totalPaused: 0,
    totalCancelled: 0,
    monthlyRecurring: 0,
    recurringCC: 0,
    invoiced: 0,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*, people(first_name, last_name, email), campaigns(name)')
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      setSubscriptions(data || []);
      calculateStats(data || []);
    } catch (error: any) {
      console.error('Error fetching subscription data:', error);
      toast.error('Failed to load subscription data');
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (data: any[]) => {
    const active = data.filter(s => s.status === 'active');
    const paused = data.filter(s => s.status === 'paused');
    const cancelled = data.filter(s => s.status === 'cancelled');
    
    const monthlyRecurring = active.reduce((sum, s) => {
      if (s.frequency === 'monthly' || s.frequency === 'monthly_hebrew') {
        return sum + (s.amount || 0);
      }
      return sum;
    }, 0);

    const recurringCC = data.filter(s => s.billing_type === 'recurring_cc').length;
    const invoiced = data.filter(s => s.billing_type === 'invoiced' || !s.billing_type).length;

    setStats({
      totalActive: active.length,
      totalPaused: paused.length,
      totalCancelled: cancelled.length,
      monthlyRecurring,
      recurringCC,
      invoiced,
    });
  };

  const getStatusData = () => [
    { name: 'Active', value: stats.totalActive, color: '#22c55e' },
    { name: 'Paused', value: stats.totalPaused, color: '#eab308' },
    { name: 'Cancelled', value: stats.totalCancelled, color: '#ef4444' },
  ];

  const getBillingTypeData = () => [
    { name: 'Auto CC', value: stats.recurringCC, color: '#3b82f6' },
    { name: 'Invoiced', value: stats.invoiced, color: '#8b5cf6' },
  ];

  const getCampaignBreakdown = () => {
    const campaignCounts: Record<string, number> = {};
    subscriptions.forEach(s => {
      const name = s.campaigns?.name || 'Unknown';
      campaignCounts[name] = (campaignCounts[name] || 0) + 1;
    });
    return Object.entries(campaignCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  };

  const handleExport = () => {
    exportToCSV(subscriptions, 'subscription-report', [
      { key: 'subscription_name', label: 'Subscription Name' },
      { key: 'people.first_name', label: 'First Name' },
      { key: 'people.last_name', label: 'Last Name' },
      { key: 'people.email', label: 'Email' },
      { key: 'campaigns.name', label: 'Campaign' },
      { key: 'amount', label: 'Amount' },
      { key: 'frequency', label: 'Frequency' },
      { key: 'billing_type', label: 'Billing Type' },
      { key: 'status', label: 'Status' },
      { key: 'start_date', label: 'Start Date' },
      { key: 'next_billing_date', label: 'Next Billing' },
    ]);
    toast.success('Subscription report exported');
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

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="shadow-elegant border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="h-4 w-4" />
              Active Subscriptions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.totalActive}</div>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-primary">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Monthly Recurring
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${stats.monthlyRecurring.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">From active subscriptions</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-blue-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              Auto-Charge (CC)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{stats.recurringCC}</div>
            <p className="text-xs text-muted-foreground mt-1">Recurring CC billing</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-purple-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Invoiced
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">{stats.invoiced}</div>
            <p className="text-xs text-muted-foreground mt-1">Manual invoicing</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid md:grid-cols-3 gap-6">
        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>Status Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={getStatusData()}
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={70}
                  dataKey="value"
                  label={(entry) => `${entry.name}: ${entry.value}`}
                >
                  {getStatusData().map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>Billing Type</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={getBillingTypeData()}
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={70}
                  dataKey="value"
                  label={(entry) => `${entry.name}: ${entry.value}`}
                >
                  {getBillingTypeData().map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>By Campaign</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={getCampaignBreakdown()} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" width={100} />
                <Tooltip />
                <Bar dataKey="count" fill="hsl(var(--primary))" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Subscriptions Table */}
      <Card className="shadow-elegant">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Subscriptions List</CardTitle>
            <CardDescription>All memberships and recurring subscriptions</CardDescription>
          </div>
          <Button onClick={handleExport} variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Subscription</TableHead>
                <TableHead>Campaign</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Frequency</TableHead>
                <TableHead>Billing</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subscriptions.slice(0, 15).map((sub) => (
                <TableRow key={sub.id}>
                  <TableCell>
                    {sub.people?.first_name} {sub.people?.last_name}
                  </TableCell>
                  <TableCell className="font-medium">{sub.subscription_name}</TableCell>
                  <TableCell>{sub.campaigns?.name || '-'}</TableCell>
                  <TableCell>${(sub.amount || 0).toFixed(2)}</TableCell>
                  <TableCell className="capitalize">{sub.frequency}</TableCell>
                  <TableCell>
                    <Badge variant={sub.billing_type === 'recurring_cc' ? 'default' : 'secondary'}>
                      {sub.billing_type === 'recurring_cc' ? 'Auto CC' : 'Invoiced'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge 
                      variant={sub.status === 'active' ? 'default' : sub.status === 'paused' ? 'secondary' : 'destructive'}
                    >
                      {sub.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {subscriptions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No subscriptions found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {subscriptions.length > 15 && (
            <p className="text-sm text-muted-foreground mt-4 text-center">
              Showing 15 of {subscriptions.length} subscriptions. Export for full list.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
