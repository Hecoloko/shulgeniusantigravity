import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2, DollarSign, Clock, AlertTriangle, CheckCircle, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exportToCSV } from "@/lib/export-utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type SortKey = 'invoice_number' | 'member' | 'invoice_date' | 'due_date' | 'total_amount' | 'amount_paid' | 'balance_due' | 'days0_30' | 'days31_60' | 'days61_90' | 'days91Plus';
type SortDirection = 'asc' | 'desc';

import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2, DollarSign, Clock, AlertTriangle, CheckCircle, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exportToCSV } from "@/lib/export-utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNavigate } from "react-router-dom";

// Types based on view_ar_stats
interface ARSummaryRow {
  person_id: string;
  first_name: string;
  last_name: string;
  hebrew_name?: string;
  balance: number;
  current_due: number; // 0-30 days
  past_30: number;     // 31-60 days
  past_60: number;     // 61-90 days
  past_90: number;     // 90+ days
}

type SortKey = 'member' | 'balance' | 'current' | 'past30' | 'past60' | 'past90';
type SortDirection = 'asc' | 'desc';

export function ARReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ARSummaryRow[]>([]);
  const [stats, setStats] = useState({
    totalAR: 0,
    current: 0,
    past30: 0,
    past60: 0,
    past90: 0,
    memberCount: 0,
  });

  const [sortKey, setSortKey] = useState<SortKey>('balance');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc'); // Default to highest debtors
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      // Query the view directly
      const { data: viewData, error } = await supabase
        .from('view_ar_stats' as any)
        .select('*');

      if (error) throw error;

      const rows = (viewData || []) as ARSummaryRow[];
      setData(rows);

      // aggregations
      const newStats = rows.reduce((acc, row) => ({
        totalAR: acc.totalAR + (row.balance || 0),
        current: acc.current + (row.current_due || 0),
        past30: acc.past30 + (row.past_30 || 0),
        past60: acc.past60 + (row.past_60 || 0),
        past90: acc.past90 + (row.past_90 || 0),
        memberCount: acc.memberCount + 1
      }), { totalAR: 0, current: 0, past30: 0, past60: 0, past90: 0, memberCount: 0 });

      setStats(newStats);
    } catch (error: any) {
      console.error('Error fetching AR view:', error);
      toast.error('Failed to load AR data');
    } finally {
      setLoading(false);
    }
  };

  const sortedData = useMemo(() => {
    const sorted = [...data].sort((a, b) => {
      let aVal: any, bVal: any;

      switch (sortKey) {
        case 'member':
          aVal = `${a.last_name || ''} ${a.first_name || ''}`.trim();
          bVal = `${b.last_name || ''} ${b.first_name || ''}`.trim();
          break;
        case 'balance':
          aVal = a.balance;
          bVal = b.balance;
          break;
        case 'current':
          aVal = a.current_due;
          bVal = b.current_due;
          break;
        case 'past30':
          aVal = a.past_30;
          bVal = b.past_30;
          break;
        case 'past60':
          aVal = a.past_60;
          bVal = b.past_60;
          break;
        case 'past90':
          aVal = a.past_90;
          bVal = b.past_90;
          break;
        default:
          return 0;
      }

      if (typeof aVal === 'string') {
        return sortDirection === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
    });
    return sorted;
  }, [data, sortKey, sortDirection]);

  const totalPages = Math.ceil(sortedData.length / itemsPerPage);
  const paginatedData = sortedData.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDirection('desc'); // Default desc for numbers usually
    }
    setCurrentPage(1);
  };

  const SortableHeader = ({ column, label, className }: { column: SortKey; label: string; className?: string }) => (
    <TableHead className={className}>
      <Button
        variant="ghost"
        size="sm"
        className="-ml-3 h-8 data-[state=open]:bg-accent"
        onClick={() => handleSort(column)}
      >
        {label}
        <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    </TableHead>
  );

  const handleExport = () => {
    const exportData = sortedData.map(row => ({
      ...row,
      full_name: `${row.first_name} ${row.last_name}`,
    }));

    exportToCSV(exportData, 'ar-aging-summary', [
      { key: 'full_name', label: 'Member' },
      { key: 'balance', label: 'Total Balance' },
      { key: 'current_due', label: 'Current (0-30)' },
      { key: 'past_30', label: '31-60 Days' },
      { key: 'past_60', label: '61-90 Days' },
      { key: 'past_90', label: '90+ Days' },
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
      {/* AR Aging Summary Cards */}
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
            <p className="text-xs text-muted-foreground mt-1">{stats.memberCount} members with balance</p>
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
            <div className="text-2xl font-bold text-yellow-600">${stats.past30.toFixed(2)}</div>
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
            <div className="text-2xl font-bold text-orange-600">${stats.past60.toFixed(2)}</div>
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
            <div className="text-2xl font-bold text-destructive">${stats.past90.toFixed(2)}</div>
          </CardContent>
        </Card>
      </div>

      {/* AR Detail Table */}
      <Card className="shadow-elegant">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>A/R Aging Summary</CardTitle>
            <CardDescription>Outstanding balances by member and age</CardDescription>
          </div>
          <Button onClick={handleExport} variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </CardHeader>
        <CardContent>
          {/* Pagination Controls */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Show</span>
              <Select value={String(itemsPerPage)} onValueChange={(v) => { setItemsPerPage(Number(v)); setCurrentPage(1); }}>
                <SelectTrigger className="w-[70px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">entries</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {sortedData.length > 0 ? `${(currentPage - 1) * itemsPerPage + 1}-${Math.min(currentPage * itemsPerPage, sortedData.length)} of ${sortedData.length}` : '0 results'}
              </span>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <SortableHeader column="member" label="Member" />
                <SortableHeader column="balance" label="Total Due" className="text-right" />
                <SortableHeader column="current" label="Current" className="text-right" />
                <SortableHeader column="past30" label="31-60" className="text-right" />
                <SortableHeader column="past60" label="61-90" className="text-right" />
                <SortableHeader column="past90" label="91+" className="text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData.map((row) => (
                <TableRow
                  key={row.person_id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => navigate(`/members/${row.person_id}`)}
                >
                  <TableCell className="font-medium">
                    {row.last_name}, {row.first_name}
                    {row.hebrew_name && <span className="text-muted-foreground text-xs ml-1">({row.hebrew_name})</span>}
                  </TableCell>
                  <TableCell className="text-right font-bold">${(row.balance || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right text-green-600">${(row.current_due || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right text-yellow-600">${(row.past_30 || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right text-orange-600">${(row.past_60 || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right text-destructive font-semibold">${(row.past_90 || 0).toFixed(2)}</TableCell>
                </TableRow>
              ))}
              {sortedData.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    No matching records found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
