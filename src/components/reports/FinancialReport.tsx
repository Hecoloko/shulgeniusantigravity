import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2, DollarSign, TrendingUp, TrendingDown, Activity } from "lucide-react";
import { toast } from "sonner";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";

export function FinancialReport() {
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [stats, setStats] = useState({
    totalBalance: 0,
    totalCredit: 0,
    totalDebt: 0,
    avgBalance: 0,
    totalInvoiced: 0,
    totalPaid: 0,
    totalOutstanding: 0,
    completedPayments: 0,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [membersRes, paymentsRes, invoicesRes] = await Promise.all([
        supabase.from('people').select('*'),
        supabase.from('payments').select('*').order('payment_date', { ascending: true }),
        supabase.from('invoices').select('total_amount, amount_paid, balance_due, status'),
      ]);

      if (membersRes.error) throw membersRes.error;
      if (paymentsRes.error) throw paymentsRes.error;
      if (invoicesRes.error) throw invoicesRes.error;

      setMembers(membersRes.data || []);
      setPayments(paymentsRes.data || []);
      setInvoices(invoicesRes.data || []);
      calculateStats(membersRes.data || [], paymentsRes.data || [], invoicesRes.data || []);
    } catch (error: any) {
      console.error('Error fetching financial data:', error);
      toast.error('Failed to load financial data');
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (memberData: any[], paymentData: any[], invoiceData: any[]) => {
    const totalBalance = memberData.reduce((sum, m) => sum + (m.balance || 0), 0);
    const totalCredit = memberData.filter(m => (m.balance || 0) < 0).reduce((sum, m) => sum + Math.abs(m.balance || 0), 0);
    const totalDebt = memberData.filter(m => (m.balance || 0) > 0).reduce((sum, m) => sum + (m.balance || 0), 0);
    const avgBalance = memberData.length > 0 ? totalBalance / memberData.length : 0;

    const totalInvoiced = invoiceData.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
    const totalPaid = paymentData.filter(p => p.status === 'completed').reduce((sum, p) => sum + (p.amount || 0), 0);
    const totalOutstanding = invoiceData.reduce((sum, inv) => sum + (inv.balance_due || 0), 0);
    const completedPayments = paymentData.filter(p => p.status === 'completed').length;

    setStats({
      totalBalance,
      totalCredit,
      totalDebt,
      avgBalance,
      totalInvoiced,
      totalPaid,
      totalOutstanding,
      completedPayments,
    });
  };

  const exportToCSV = () => {
    const headers = ['First Name', 'Last Name', 'Email', 'Balance', 'Status'];
    const rows = members.map(m => [
      m.first_name || '',
      m.last_name || '',
      m.email || '',
      m.balance || 0,
      (m.balance || 0) > 0 ? 'Owes' : (m.balance || 0) < 0 ? 'Credit' : 'Even'
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financial-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    
    toast.success('Financial report exported successfully');
  };

  const getBalanceDistribution = () => {
    const ranges = [
      { range: 'Credit ($500+)', min: -Infinity, max: -500, count: 0 },
      { range: 'Credit ($0-$500)', min: -500, max: 0, count: 0 },
      { range: 'Even ($0)', min: 0, max: 0, count: 0 },
      { range: 'Owes ($0-$500)', min: 0, max: 500, count: 0 },
      { range: 'Owes ($500+)', min: 500, max: Infinity, count: 0 },
    ];

    members.forEach(m => {
      const balance = m.balance || 0;
      if (balance < -500) ranges[0].count++;
      else if (balance < 0) ranges[1].count++;
      else if (balance === 0) ranges[2].count++;
      else if (balance <= 500) ranges[3].count++;
      else ranges[4].count++;
    });

    return ranges;
  };

  const getPaymentTrend = () => {
    const monthlyData: Record<string, number> = {};
    
    payments.forEach(p => {
      const date = new Date(p.payment_date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      monthlyData[monthKey] = (monthlyData[monthKey] || 0) + (p.amount || 0);
    });

    return Object.entries(monthlyData)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, amount]) => ({
        month: new Date(month + '-01').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        amount: Number(amount.toFixed(2))
      }));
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

  const balanceData = getBalanceDistribution();
  const trendData = getPaymentTrend();

  return (
    <div className="space-y-6">
      {/* Invoice & Payment Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="shadow-elegant border-l-4 border-l-primary">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Total Invoiced
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${stats.totalInvoiced.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              All-time invoices
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Total Collected
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              ${stats.totalPaid.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.completedPayments} payments
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-destructive">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingDown className="h-4 w-4" />
              Outstanding
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              ${stats.totalOutstanding.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Unpaid invoice balances
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-yellow-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Activity className="h-4 w-4" />
              Collection Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.totalInvoiced > 0 ? ((stats.totalPaid / stats.totalInvoiced) * 100).toFixed(1) : 0}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Of invoiced amount
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Member Balance Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Net Balance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${Math.abs(stats.totalBalance).toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.totalBalance >= 0 ? 'Owed to shul' : 'Credit balance'}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Members Owe
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              ${stats.totalDebt.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Debt from members
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingDown className="h-4 w-4" />
              Member Credits
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              ${stats.totalCredit.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Prepaid by members
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Activity className="h-4 w-4" />
              Avg Balance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${Math.abs(stats.avgBalance).toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Per member
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>Balance Distribution</CardTitle>
            <CardDescription>Member balances by range</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={balanceData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="range" angle={-45} textAnchor="end" height={80} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="hsl(var(--primary))" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>Payment Trend</CardTitle>
            <CardDescription>Last 6 months of payments</CardDescription>
          </CardHeader>
          <CardContent>
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="amount" stroke="hsl(var(--primary))" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                No payment data available
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Export */}
      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle>Export Data</CardTitle>
          <CardDescription>Download financial data for external analysis</CardDescription>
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
