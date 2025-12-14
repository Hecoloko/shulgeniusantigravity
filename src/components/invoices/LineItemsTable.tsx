import { useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ColumnVisibilityDropdown, ColumnConfig } from "@/components/ui/column-visibility-dropdown";
import { Download, FileText } from "lucide-react";
import { exportToCSV, formatDateForExport, formatCurrencyForExport } from "@/lib/export-utils";

interface InvoiceItem {
  id: string;
  description: string;
  quantity: number | null;
  unit_price: number;
  total_amount: number;
  event_date: string | null;
  parsha_chodesh: string | null;
  notes: string | null;
  created_at: string;
  invoice: {
    invoice_number: string;
    invoice_date: string;
    people: {
      first_name: string;
      last_name: string;
    } | null;
  } | null;
  campaign: {
    name: string;
  } | null;
}

interface LineItemsTableProps {
  lineItems: InvoiceItem[];
}

export function LineItemsTable({ lineItems }: LineItemsTableProps) {
  const [columnConfig, setColumnConfig] = useState<ColumnConfig[]>([
    { key: 'invoice_number', label: 'Invoice #', visible: true },
    { key: 'member', label: 'Member', visible: true },
    { key: 'description', label: 'Description', visible: true },
    { key: 'campaign', label: 'Campaign', visible: true },
    { key: 'event_date', label: 'Event Date', visible: true },
    { key: 'parsha_chodesh', label: 'Parsha/Chodesh', visible: false },
    { key: 'quantity', label: 'Qty', visible: true },
    { key: 'unit_price', label: 'Unit Price', visible: true },
    { key: 'total_amount', label: 'Total', visible: true },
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
      if (col.key === 'invoice_number') return { key: 'invoice_number', label: 'Invoice #' };
      if (col.key === 'member') return { key: 'member', label: 'Member' };
      if (col.key === 'campaign') return { key: 'campaign_name', label: 'Campaign' };
      return { key: col.key, label: col.label };
    });

    const exportData = lineItems.map(item => ({
      ...item,
      invoice_number: item.invoice?.invoice_number || '',
      member: item.invoice?.people ? `${item.invoice.people.first_name} ${item.invoice.people.last_name}` : '',
      campaign_name: item.campaign?.name || '',
      event_date: formatDateForExport(item.event_date),
      unit_price: formatCurrencyForExport(item.unit_price),
      total_amount: formatCurrencyForExport(item.total_amount),
    }));

    exportToCSV(exportData, 'line-items-export', exportColumns);
  };

  const isVisible = (key: string) => columnConfig.find(c => c.key === key)?.visible;

  if (lineItems.length === 0) {
    return (
      <Card className="shadow-elegant">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <FileText className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No Line Items</h3>
          <p className="text-muted-foreground text-center">
            Invoice line items will appear here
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
                {isVisible('invoice_number') && <TableHead>Invoice #</TableHead>}
                {isVisible('member') && <TableHead>Member</TableHead>}
                {isVisible('description') && <TableHead>Description</TableHead>}
                {isVisible('campaign') && <TableHead>Campaign</TableHead>}
                {isVisible('event_date') && <TableHead>Event Date</TableHead>}
                {isVisible('parsha_chodesh') && <TableHead>Parsha/Chodesh</TableHead>}
                {isVisible('quantity') && <TableHead className="text-right">Qty</TableHead>}
                {isVisible('unit_price') && <TableHead className="text-right">Unit Price</TableHead>}
                {isVisible('total_amount') && <TableHead className="text-right">Total</TableHead>}
                {isVisible('notes') && <TableHead>Notes</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lineItems.map((item) => (
                <TableRow key={item.id}>
                  {isVisible('invoice_number') && (
                    <TableCell className="font-medium">{item.invoice?.invoice_number || '-'}</TableCell>
                  )}
                  {isVisible('member') && (
                    <TableCell>
                      {item.invoice?.people 
                        ? `${item.invoice.people.first_name} ${item.invoice.people.last_name}` 
                        : '-'}
                    </TableCell>
                  )}
                  {isVisible('description') && (
                    <TableCell className="max-w-xs truncate">{item.description}</TableCell>
                  )}
                  {isVisible('campaign') && (
                    <TableCell>{item.campaign?.name || '-'}</TableCell>
                  )}
                  {isVisible('event_date') && (
                    <TableCell>
                      {item.event_date ? new Date(item.event_date).toLocaleDateString() : '-'}
                    </TableCell>
                  )}
                  {isVisible('parsha_chodesh') && (
                    <TableCell>{item.parsha_chodesh || '-'}</TableCell>
                  )}
                  {isVisible('quantity') && (
                    <TableCell className="text-right">{item.quantity || 1}</TableCell>
                  )}
                  {isVisible('unit_price') && (
                    <TableCell className="text-right">${Number(item.unit_price).toFixed(2)}</TableCell>
                  )}
                  {isVisible('total_amount') && (
                    <TableCell className="text-right font-medium">
                      ${Number(item.total_amount).toFixed(2)}
                    </TableCell>
                  )}
                  {isVisible('notes') && (
                    <TableCell className="max-w-xs truncate">{item.notes || '-'}</TableCell>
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
