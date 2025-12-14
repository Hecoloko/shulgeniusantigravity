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
    days0_30: 0,
    days31_60: 0,
    days61_90: 0,
    days91Plus: 0,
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
    let days0_30 = 0, days31_60 = 0, days61_90 = 0, days91Plus = 0, overdueCount = 0;

    data.forEach(inv => {
      const balance = inv.balance_due || 0;
      const dueDate = inv.due_date ? new Date(inv.due_date) : new Date(inv.invoice_date);
      const daysPast = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

      if (daysPast <= 30) {
        days0_30 += balance;
      } else if (daysPast <= 60) {
        days31_60 += balance;
        overdueCount++;
      } else if (daysPast <= 90) {
        days61_90 += balance;
        overdueCount++;
      } else {
        days91Plus += balance;
        overdueCount++;
      }
    });

    setStats({
      totalAR: days0_30 + days31_60 + days61_90 + days91Plus,
      days0_30,
      days31_60,
      days61_90,
      days91Plus,
      overdueCount,
    });
  };

  const getAgingBuckets = (invoice: any) => {
    const now = new Date();
    const dueDate = invoice.due_date ? new Date(invoice.due_date) : new Date(invoice.invoice_date);
    const daysPast = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
    const balance = invoice.balance_due || 0;

    return {
      days0_30: daysPast <= 30 ? balance : 0,
      days31_60: daysPast > 30 && daysPast <= 60 ? balance : 0,
      days61_90: daysPast > 60 && daysPast <= 90 ? balance : 0,
      days91Plus: daysPast > 90 ? balance : 0,
    };
  };

  const handleExport = () => {
    const exportData = invoices.map(inv => {
      const buckets = getAgingBuckets(inv);
      return {
        ...inv,
        days0_30: buckets.days0_30 || '',
        days31_60: buckets.days31_60 || '',
        days61_90: buckets.days61_90 || '',
        days91Plus: buckets.days91Plus || '',
      };
    });

    exportToCSV(exportData, 'ar-aging-report', [
      { key: 'invoice_number', label: 'Invoice #' },
      { key: 'people.first_name', label: 'First Name' },
      { key: 'people.last_name', label: 'Last Name' },
      { key: 'people.email', label: 'Email' },
      { key: 'invoice_date', label: 'Invoice Date' },
      { key: 'due_date', label: 'Due Date' },
      { key: 'total_amount', label: 'Total Amount' },
      { key: 'amount_paid', label: 'Amount Paid' },
      { key: 'balance_due', label: 'Balance Due' },
      { key: 'days0_30', label: '0-30' },
      { key: 'days31_60', label: '31-60' },
      { key: 'days61_90', label: '61-90' },
      { key: 'days91Plus', label: '91+' },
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
              0-30 Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">${stats.days0_30.toFixed(2)}</div>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-yellow-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="h-4 w-4" />
              31-60 Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">${stats.days31_60.toFixed(2)}</div>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-orange-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="h-4 w-4" />
              61-90 Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">${stats.days61_90.toFixed(2)}</div>
          </CardContent>
        </Card>

        <Card className="shadow-elegant border-l-4 border-l-destructive">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              91+ Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">${stats.days91Plus.toFixed(2)}</div>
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
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="text-right">0-30</TableHead>
                <TableHead className="text-right">31-60</TableHead>
                <TableHead className="text-right">61-90</TableHead>
                <TableHead className="text-right">91+</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.slice(0, 50).map((inv) => {
                const buckets = getAgingBuckets(inv);
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-medium">{inv.invoice_number}</TableCell>
                    <TableCell>
                      {inv.people?.first_name} {inv.people?.last_name}
                    </TableCell>
                    <TableCell>{new Date(inv.invoice_date).toLocaleDateString()}</TableCell>
                    <TableCell>{inv.due_date ? new Date(inv.due_date).toLocaleDateString() : '-'}</TableCell>
                    <TableCell className="text-right">${(inv.total_amount || 0).toFixed(2)}</TableCell>
                    <TableCell className="text-right">${(inv.amount_paid || 0).toFixed(2)}</TableCell>
                    <TableCell className="text-right font-semibold">${(inv.balance_due || 0).toFixed(2)}</TableCell>
                    <TableCell className="text-right">{buckets.days0_30 ? `$${buckets.days0_30.toFixed(2)}` : ''}</TableCell>
                    <TableCell className="text-right text-yellow-600">{buckets.days31_60 ? `$${buckets.days31_60.toFixed(2)}` : ''}</TableCell>
                    <TableCell className="text-right text-orange-600">{buckets.days61_90 ? `$${buckets.days61_90.toFixed(2)}` : ''}</TableCell>
                    <TableCell className="text-right text-destructive">{buckets.days91Plus ? `$${buckets.days91Plus.toFixed(2)}` : ''}</TableCell>
                  </TableRow>
                );
              })}
              {invoices.length === 0 && (
                <TableRow>
                  <TableCell colSpan={11} className="text-center text-muted-foreground py-8">
                    No outstanding invoices
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {invoices.length > 50 && (
            <p className="text-sm text-muted-foreground mt-4 text-center">
              Showing 50 of {invoices.length} invoices. Export for full list.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
