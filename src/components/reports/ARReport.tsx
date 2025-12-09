import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2, DollarSign, Clock, AlertTriangle, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { exportToCSV, formatDateForExport, formatCurrencyForExport } from "@/lib/export-utils";

export function ARReport() {
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [stats, setStats] = useState({
    totalAR: 0,
    current: 0,
    days30: 0,
    days60: 0,
    days90Plus: 0,
    overdueCount: 0,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('*, people(first_name, last_name, email)')
        .gt('balance_due', 0)
        .order('due_date', { ascending: true });

      if (error) throw error;
      
      setInvoices(data || []);
      calculateStats(data || []);
    } catch (error: any) {
      console.error('Error fetching AR data:', error);
      toast.error('Failed to load AR data');
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (data: any[]) => {
    const now = new Date();
    let current = 0, days30 = 0, days60 = 0, days90Plus = 0, overdueCount = 0;

    data.forEach(inv => {
      const balance = inv.balance_due || 0;
      const dueDate = inv.due_date ? new Date(inv.due_date) : new Date(inv.invoice_date);
      const daysPast = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

      if (daysPast <= 0) {
        current += balance;
      } else if (daysPast <= 30) {
        days30 += balance;
        overdueCount++;
      } else if (daysPast <= 60) {
        days60 += balance;
        overdueCount++;
      } else {
        days90Plus += balance;
        overdueCount++;
      }
    });

    setStats({
      totalAR: current + days30 + days60 + days90Plus,
      current,
      days30,
      days60,
      days90Plus,
      overdueCount,
    });
  };

  const getAgingStatus = (invoice: any) => {
    const now = new Date();
    const dueDate = invoice.due_date ? new Date(invoice.due_date) : new Date(invoice.invoice_date);
    const daysPast = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

    if (daysPast <= 0) return { label: 'Current', variant: 'default' as const };
    if (daysPast <= 30) return { label: '1-30 Days', variant: 'secondary' as const };
    if (daysPast <= 60) return { label: '31-60 Days', variant: 'outline' as const };
    return { label: '90+ Days', variant: 'destructive' as const };
  };

  const handleExport = () => {
    exportToCSV(invoices, 'ar-aging-report', [
      { key: 'invoice_number', label: 'Invoice #' },
      { key: 'people.first_name', label: 'First Name' },
      { key: 'people.last_name', label: 'Last Name' },
      { key: 'people.email', label: 'Email' },
      { key: 'invoice_date', label: 'Invoice Date' },
      { key: 'due_date', label: 'Due Date' },
      { key: 'total_amount', label: 'Total Amount' },
      { key: 'amount_paid', label: 'Amount Paid' },
      { key: 'balance_due', label: 'Balance Due' },
    ]);
    toast.success('AR report exported');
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
      {/* AR Aging Summary */}
      <div className="grid md:grid-cols-5 gap-4">
        <Card className="shadow-elegant border-l-4 border-l-primary">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Total A/R
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${stats.totalAR.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">{invoices.length} open invoices</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CheckCircle className="h-4 w-4" />
              Current
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">${stats.current.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">Not yet due</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-yellow-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="h-4 w-4" />
              1-30 Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">${stats.days30.toFixed(2)}</div>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-orange-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="h-4 w-4" />
              31-60 Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">${stats.days60.toFixed(2)}</div>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-destructive">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              90+ Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">${stats.days90Plus.toFixed(2)}</div>
          </CardContent>
        </Card>
      </div>

      {/* AR Detail Table */}
      <Card className="shadow-elegant">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Accounts Receivable Aging</CardTitle>
            <CardDescription>Outstanding invoices by aging bucket</CardDescription>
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
                <TableHead>Invoice #</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Invoice Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Balance Due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.slice(0, 20).map((inv) => {
                const status = getAgingStatus(inv);
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-medium">{inv.invoice_number}</TableCell>
                    <TableCell>
                      {inv.people?.first_name} {inv.people?.last_name}
                    </TableCell>
                    <TableCell>{new Date(inv.invoice_date).toLocaleDateString()}</TableCell>
                    <TableCell>{inv.due_date ? new Date(inv.due_date).toLocaleDateString() : '-'}</TableCell>
                    <TableCell className="font-semibold">${(inv.balance_due || 0).toFixed(2)}</TableCell>
                    <TableCell>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
              {invoices.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    No outstanding invoices
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {invoices.length > 20 && (
            <p className="text-sm text-muted-foreground mt-4 text-center">
              Showing 20 of {invoices.length} invoices. Export for full list.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
