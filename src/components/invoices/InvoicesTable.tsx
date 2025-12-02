import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye, DollarSign } from "lucide-react";
import { useState } from "react";
import { InvoiceDetailDialog } from "./InvoiceDetailDialog";
import { RecordPaymentDialog } from "./RecordPaymentDialog";

interface InvoicesTableProps {
  invoices: any[];
  onInvoiceUpdated: () => void;
}

export function InvoicesTable({ invoices, onInvoiceUpdated }: InvoicesTableProps) {
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<any | null>(null);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'default';
      case 'overdue':
        return 'destructive';
      case 'partial':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  return (
    <>
      <Card className="shadow-elegant overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((invoice) => (
                <TableRow key={invoice.id} className="hover:bg-muted/50">
                  <TableCell className="font-medium">
                    {invoice.invoice_number}
                  </TableCell>
                  <TableCell>
                    <div>
                      <div className="font-medium">
                        {invoice.people?.first_name} {invoice.people?.last_name}
                      </div>
                      {invoice.people?.email && (
                        <div className="text-sm text-muted-foreground">
                          {invoice.people.email}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {new Date(invoice.invoice_date).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    {invoice.due_date 
                      ? new Date(invoice.due_date).toLocaleDateString()
                      : '-'}
                  </TableCell>
                  <TableCell>
                    ${(invoice.total_amount || 0).toFixed(2)}
                  </TableCell>
                  <TableCell className="font-semibold">
                    ${(invoice.balance_due || 0).toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={getStatusColor(invoice.status)}>
                      {invoice.status?.toUpperCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => setSelectedInvoice(invoice)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {invoice.status !== 'paid' && (
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => setPaymentInvoice(invoice)}
                        >
                          <DollarSign className="h-4 w-4 text-green-600" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {selectedInvoice && (
        <InvoiceDetailDialog
          open={!!selectedInvoice}
          onOpenChange={(open) => !open && setSelectedInvoice(null)}
          invoice={selectedInvoice}
          onInvoiceUpdated={onInvoiceUpdated}
        />
      )}

      {paymentInvoice && (
        <RecordPaymentDialog
          open={!!paymentInvoice}
          onOpenChange={(open) => !open && setPaymentInvoice(null)}
          invoice={paymentInvoice}
          onPaymentRecorded={onInvoiceUpdated}
        />
      )}
    </>
  );
}
