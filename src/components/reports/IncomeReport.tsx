import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2, DollarSign, TrendingUp, Calendar, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exportToCSV } from "@/lib/export-utils";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from "recharts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function IncomeReport() {
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [stats, setStats] = useState({
    yearTotal: 0,
    avgMonthly: 0,
    topMonth: '',
    topMonthAmount: 0,
  });

  const years = Array.from({ length: 5 }, (_, i) => (new Date().getFullYear() - i).toString());

  useEffect(() => {
    fetchData();
  }, [selectedYear]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const startDate = `${selectedYear}-01-01`;
      const endDate = `${selectedYear}-12-31`;

      const [paymentsRes, campaignsRes] = await Promise.all([
        supabase
          .from('payments')
          .select('*, campaigns(name)')
          .gte('payment_date', startDate)
          .lte('payment_date', endDate)
          .eq('status', 'completed')
          .order('payment_date', { ascending: true }),
        supabase.from('campaigns').select('id, name'),
      ]);

      if (paymentsRes.error) throw paymentsRes.error;
      if (campaignsRes.error) throw campaignsRes.error;
      
      setPayments(paymentsRes.data || []);
      setCampaigns(campaignsRes.data || []);
      calculateStats(paymentsRes.data || []);
    } catch (error: any) {
      console.error('Error fetching income data:', error);
      toast.error('Failed to load income data');
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (data: any[]) => {
    const yearTotal = data.reduce((sum, p) => sum + (p.amount || 0), 0);
    
    const monthlyTotals: Record<string, number> = {};
    data.forEach(p => {
      const month = new Date(p.payment_date).toLocaleDateString('en-US', { month: 'short' });
      monthlyTotals[month] = (monthlyTotals[month] || 0) + (p.amount || 0);
    });

    const months = Object.keys(monthlyTotals);
    const avgMonthly = months.length > 0 ? yearTotal / months.length : 0;
    
    let topMonth = '', topMonthAmount = 0;
    Object.entries(monthlyTotals).forEach(([month, amount]) => {
      if (amount > topMonthAmount) {
        topMonth = month;
        topMonthAmount = amount;
      }
    });

    setStats({ yearTotal, avgMonthly, topMonth, topMonthAmount });
  };

  const getMonthlyData = () => {
    const allMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyTotals: Record<string, number> = {};
    
    allMonths.forEach(m => { monthlyTotals[m] = 0; });
    
    payments.forEach(p => {
      const month = new Date(p.payment_date).toLocaleDateString('en-US', { month: 'short' });
      monthlyTotals[month] = (monthlyTotals[month] || 0) + (p.amount || 0);
    });

    return allMonths.map(month => ({
      month,
      amount: Number(monthlyTotals[month].toFixed(2)),
    }));
  };

  const getCampaignBreakdown = () => {
    const campaignTotals: Record<string, number> = {};
    payments.forEach(p => {
      const name = p.campaigns?.name || 'Uncategorized';
      campaignTotals[name] = (campaignTotals[name] || 0) + (p.amount || 0);
    });
    return Object.entries(campaignTotals)
      .map(([name, amount]) => ({ name, amount: Number(amount.toFixed(2)) }))
      .sort((a, b) => b.amount - a.amount);
  };

  const getPaymentMethodBreakdown = () => {
    const methodTotals: Record<string, number> = {};
    payments.forEach(p => {
      const method = p.payment_method || 'Unknown';
      methodTotals[method] = (methodTotals[method] || 0) + (p.amount || 0);
    });
    return Object.entries(methodTotals)
      .map(([method, amount]) => ({ method, amount: Number(amount.toFixed(2)) }))
      .sort((a, b) => b.amount - a.amount);
  };

  const handleExport = () => {
    const monthlyData = getMonthlyData();
    const exportData = monthlyData.map(m => ({ ...m, year: selectedYear }));
    exportToCSV(exportData, `income-report-${selectedYear}`, [
      { key: 'year', label: 'Year' },
      { key: 'month', label: 'Month' },
      { key: 'amount', label: 'Amount' },
    ]);
    toast.success('Income report exported');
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

  const monthlyData = getMonthlyData();
  const campaignData = getCampaignBreakdown();
  const methodData = getPaymentMethodBreakdown();

  return (
    <div className="space-y-6">
      {/* Year Selector */}
      <div className="flex items-center gap-4">
        <label className="text-sm font-medium">Year:</label>
        <Select value={selectedYear} onValueChange={setSelectedYear}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map(year => (
              <SelectItem key={year} value={year}>{year}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Summary Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="shadow-elegant border-l-4 border-l-primary">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Year Total
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${stats.yearTotal.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">{selectedYear} income</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Avg Monthly
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">${stats.avgMonthly.toFixed(2)}</div>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-blue-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Best Month
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{stats.topMonth || '-'}</div>
            <p className="text-xs text-muted-foreground mt-1">${stats.topMonthAmount.toFixed(2)}</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-purple-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              Transactions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">{payments.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Completed payments</p>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Chart */}
      <Card className="shadow-elegant">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Monthly Income</CardTitle>
            <CardDescription>Income by month for {selectedYear}</CardDescription>
          </div>
          <Button onClick={handleExport} variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={350}>
            <BarChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip formatter={(value) => [`$${value}`, 'Income']} />
              <Bar dataKey="amount" fill="hsl(var(--primary))" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Breakdowns */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>By Campaign</CardTitle>
            <CardDescription>Income breakdown by campaign</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campaign</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaignData.map((item) => (
                  <TableRow key={item.name}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-right">${item.amount.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      {stats.yearTotal > 0 ? ((item.amount / stats.yearTotal) * 100).toFixed(1) : 0}%
                    </TableCell>
                  </TableRow>
                ))}
                {campaignData.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      No data
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader>
            <CardTitle>By Payment Method</CardTitle>
            <CardDescription>Income breakdown by payment method</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Method</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {methodData.map((item) => (
                  <TableRow key={item.method}>
                    <TableCell className="font-medium capitalize">{item.method}</TableCell>
                    <TableCell className="text-right">${item.amount.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      {stats.yearTotal > 0 ? ((item.amount / stats.yearTotal) * 100).toFixed(1) : 0}%
                    </TableCell>
                  </TableRow>
                ))}
                {methodData.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      No data
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
