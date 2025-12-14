import { useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ColumnVisibilityDropdown, ColumnConfig } from "@/components/ui/column-visibility-dropdown";
import { Download, DollarSign } from "lucide-react";
import { exportToCSV, formatDateForExport, formatCurrencyForExport } from "@/lib/export-utils";

interface Payment {
  id: string;
  payment_date: string;
  amount: number;
  payment_method: string | null;
  status: string | null;
  notes: string | null;
  people: {
    first_name: string;
    last_name: string;
    email: string | null;
  } | null;
  campaign: {
    name: string;
  } | null;
}

interface DonationsTableProps {
  donations: Payment[];
}

export function DonationsTable({ donations }: DonationsTableProps) {
  const [columnConfig, setColumnConfig] = useState<ColumnConfig[]>([
    { key: 'payment_date', label: 'Date', visible: true },
    { key: 'donor', label: 'Donor', visible: true },
    { key: 'email', label: 'Email', visible: true },
    { key: 'campaign', label: 'Campaign', visible: true },
    { key: 'amount', label: 'Amount', visible: true },
    { key: 'payment_method', label: 'Method', visible: true },
    { key: 'status', label: 'Status', visible: true },
    { key: 'notes', label: 'Notes', visible: false },
  ]);

  const toggleColumn = (key: string) => {
    setColumnConfig(prev => 
      prev.map(col => col.key === key ? { ...col, visible: !col.visible } : col)
    );
  };

  const handleExportCSV = () => {
    const visibleColumns = columnConfig.filter(col => col.visible);
    const exportColumns = visibleColumns.map(col => {
      if (col.key === 'donor') return { key: 'donor', label: 'Donor' };
      if (col.key === 'email') return { key: 'people.email', label: 'Email' };
      if (col.key === 'campaign') return { key: 'campaign.name', label: 'Campaign' };
      return { key: col.key, label: col.label };
    });

    const exportData = donations.map(d => ({
      ...d,
      donor: d.people ? `${d.people.first_name} ${d.people.last_name}` : '',
      payment_date: formatDateForExport(d.payment_date),
      amount: formatCurrencyForExport(d.amount),
    }));

    exportToCSV(exportData, 'donations-export', exportColumns);
  };

  const isVisible = (key: string) => columnConfig.find(c => c.key === key)?.visible;

  if (donations.length === 0) {
    return (
      <Card className="shadow-elegant">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <DollarSign className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No Donations</h3>
          <p className="text-muted-foreground text-center">
            One-time donations will appear here
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-elegant">
      <CardContent className="py-4">
        <div className="flex justify-end gap-2 mb-4">
          <ColumnVisibilityDropdown columns={columnConfig} onToggle={toggleColumn} />
          <Button variant="outline" size="sm" onClick={handleExportCSV}>
            <Download className="h-4 w-4 mr-2" />
            EXPORT
          </Button>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {isVisible('payment_date') && <TableHead>Date</TableHead>}
                {isVisible('donor') && <TableHead>Donor</TableHead>}
                {isVisible('email') && <TableHead>Email</TableHead>}
                {isVisible('campaign') && <TableHead>Campaign</TableHead>}
                {isVisible('amount') && <TableHead className="text-right">Amount</TableHead>}
                {isVisible('payment_method') && <TableHead>Method</TableHead>}
                {isVisible('status') && <TableHead>Status</TableHead>}
                {isVisible('notes') && <TableHead>Notes</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {donations.map((donation) => (
                <TableRow key={donation.id}>
                  {isVisible('payment_date') && (
                    <TableCell>{new Date(donation.payment_date).toLocaleDateString()}</TableCell>
                  )}
                  {isVisible('donor') && (
                    <TableCell className="font-medium">
                      {donation.people ? `${donation.people.first_name} ${donation.people.last_name}` : '-'}
                    </TableCell>
                  )}
                  {isVisible('email') && (
                    <TableCell>{donation.people?.email || '-'}</TableCell>
                  )}
                  {isVisible('campaign') && (
                    <TableCell>{donation.campaign?.name || '-'}</TableCell>
                  )}
                  {isVisible('amount') && (
                    <TableCell className="text-right font-medium">
                      ${Number(donation.amount).toFixed(2)}
                    </TableCell>
                  )}
                  {isVisible('payment_method') && (
                    <TableCell className="capitalize">{donation.payment_method || '-'}</TableCell>
                  )}
                  {isVisible('status') && (
                    <TableCell>
                      <span className={`px-2 py-1 rounded text-xs ${
                        donation.status === 'completed' ? 'bg-green-100 text-green-800' :
                        donation.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                        donation.status === 'failed' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {donation.status || 'unknown'}
                      </span>
                    </TableCell>
                  )}
                  {isVisible('notes') && (
                    <TableCell className="max-w-xs truncate">{donation.notes || '-'}</TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
