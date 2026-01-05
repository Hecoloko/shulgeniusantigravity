import { Document, Page, Text, View, StyleSheet, pdf } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 11,
    fontFamily: "Helvetica",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 30,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#1e3a5f",
  },
  invoiceInfo: {
    textAlign: "right",
  },
  invoiceNumber: {
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: 4,
  },
  infoRow: {
    marginBottom: 2,
    color: "#666",
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "bold",
    marginBottom: 8,
    color: "#1e3a5f",
  },
  billTo: {
    backgroundColor: "#f8f9fa",
    padding: 12,
    borderRadius: 4,
  },
  billToName: {
    fontSize: 13,
    fontWeight: "bold",
    marginBottom: 4,
  },
  table: {
    marginTop: 20,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#1e3a5f",
    color: "#fff",
    padding: 8,
    fontWeight: "bold",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    padding: 8,
  },
  tableRowAlt: {
    backgroundColor: "#f8f9fa",
  },
  colDescription: { width: "50%" },
  colQty: { width: "15%", textAlign: "center" },
  colPrice: { width: "17%", textAlign: "right" },
  colTotal: { width: "18%", textAlign: "right" },
  totals: {
    marginTop: 20,
    alignItems: "flex-end",
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 4,
    width: 200,
  },
  totalLabel: {
    width: 100,
    textAlign: "right",
    paddingRight: 10,
  },
  totalValue: {
    width: 100,
    textAlign: "right",
    fontWeight: "bold",
  },
  balanceDue: {
    fontSize: 14,
    color: "#dc2626",
    fontWeight: "bold",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 2,
    borderTopColor: "#1e3a5f",
  },
  footer: {
    position: "absolute",
    bottom: 40,
    left: 40,
    right: 40,
    textAlign: "center",
    color: "#999",
    fontSize: 9,
    borderTopWidth: 1,
    borderTopColor: "#eee",
    paddingTop: 10,
  },
  paymentLink: {
    marginTop: 30,
    padding: 15,
    backgroundColor: "#f0f9ff",
    borderRadius: 4,
    textAlign: "center",
  },
  paymentLinkTitle: {
    fontSize: 12,
    fontWeight: "bold",
    marginBottom: 8,
    color: "#1e3a5f",
  },
  paymentLinkUrl: {
    fontSize: 10,
    color: "#2563eb",
    wordBreak: "break-all",
  },
});

interface InvoiceItem {
  description: string;
  quantity?: number;
  unit_price: number;
  total_amount: number;
}

interface InvoicePDFProps {
  invoice: {
    invoice_number: string;
    invoice_date: string;
    due_date?: string;
    total_amount: number;
    amount_paid?: number;
    balance_due: number;
    notes?: string;
    people?: {
      first_name: string;
      last_name: string;
      email?: string;
      phone?: string;
      address?: string;
      city?: string;
      state?: string;
      zip?: string;
    };
  };
  items: InvoiceItem[];
  shulName?: string;
  shulAddress?: string;
  paymentUrl?: string;
}

export function InvoicePDFDocument({
  invoice,
  items,
  shulName = "Organization",
  shulAddress = "",
  paymentUrl,
}: InvoicePDFProps) {
  const memberName = invoice.people
    ? `${invoice.people.first_name} ${invoice.people.last_name}`
    : "Member";

  const formatAddress = () => {
    const parts = [];
    if (invoice.people?.address) parts.push(invoice.people.address);
    const cityStateZip = [
      invoice.people?.city,
      invoice.people?.state,
      invoice.people?.zip,
    ].filter(Boolean).join(", ");
    if (cityStateZip) parts.push(cityStateZip);
    return parts;
  };

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>{shulName}</Text>
            {shulAddress && <Text style={styles.infoRow}>{shulAddress}</Text>}
          </View>
          <View style={styles.invoiceInfo}>
            <Text style={styles.invoiceNumber}>INVOICE #{invoice.invoice_number}</Text>
            <Text style={styles.infoRow}>
              Date: {new Date(invoice.invoice_date).toLocaleDateString()}
            </Text>
            {invoice.due_date && (
              <Text style={styles.infoRow}>
                Due: {new Date(invoice.due_date).toLocaleDateString()}
              </Text>
            )}
          </View>
        </View>

        {/* Bill To */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bill To:</Text>
          <View style={styles.billTo}>
            <Text style={styles.billToName}>{memberName}</Text>
            {invoice.people?.email && (
              <Text style={styles.infoRow}>{invoice.people.email}</Text>
            )}
            {invoice.people?.phone && (
              <Text style={styles.infoRow}>{invoice.people.phone}</Text>
            )}
            {formatAddress().map((line, i) => (
              <Text key={i} style={styles.infoRow}>{line}</Text>
            ))}
          </View>
        </View>

        {/* Items Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.colDescription}>Description</Text>
            <Text style={styles.colQty}>Qty</Text>
            <Text style={styles.colPrice}>Price</Text>
            <Text style={styles.colTotal}>Total</Text>
          </View>
          {items.map((item, index) => (
            <View
              key={index}
              style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}
            >
              <Text style={styles.colDescription}>{item.description}</Text>
              <Text style={styles.colQty}>{item.quantity || 1}</Text>
              <Text style={styles.colPrice}>${item.unit_price.toFixed(2)}</Text>
              <Text style={styles.colTotal}>${item.total_amount.toFixed(2)}</Text>
            </View>
          ))}
        </View>

        {/* Totals */}
        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Subtotal:</Text>
            <Text style={styles.totalValue}>${invoice.total_amount.toFixed(2)}</Text>
          </View>
          {(invoice.amount_paid || 0) > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Paid:</Text>
              <Text style={styles.totalValue}>-${(invoice.amount_paid || 0).toFixed(2)}</Text>
            </View>
          )}
          <View style={[styles.totalRow, styles.balanceDue]}>
            <Text style={styles.totalLabel}>Balance Due:</Text>
            <Text style={styles.totalValue}>${invoice.balance_due.toFixed(2)}</Text>
          </View>
        </View>

        {/* Payment Link */}
        {paymentUrl && invoice.balance_due > 0 && (
          <View style={styles.paymentLink}>
            <Text style={styles.paymentLinkTitle}>Pay Online</Text>
            <Text style={styles.paymentLinkUrl}>{paymentUrl}</Text>
          </View>
        )}

        {/* Notes */}
        {invoice.notes && (
          <View style={[styles.section, { marginTop: 20 }]}>
            <Text style={styles.sectionTitle}>Notes:</Text>
            <Text>{invoice.notes}</Text>
          </View>
        )}

        {/* Footer */}
        <Text style={styles.footer}>
          Thank you for your support! • {shulName}
        </Text>
      </Page>
    </Document>
  );
}

export async function generateInvoicePDF(props: InvoicePDFProps): Promise<Blob> {
  const doc = <InvoicePDFDocument {...props} />;
  return await pdf(doc).toBlob();
}

export async function downloadInvoicePDF(props: InvoicePDFProps, filename?: string) {
  const blob = await generateInvoicePDF(props);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || `invoice-${props.invoice.invoice_number}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function printInvoicePDF(props: InvoicePDFProps) {
  const blob = await generateInvoicePDF(props);
  const url = URL.createObjectURL(blob);
  const windowRef = window.open(url, '_blank');
  // Note: automatic printing from JS is restricted in some browsers/contexts for blobs
  // but opening the PDF is sufficient for the user to click Print.
  if (windowRef) {
    // Optional: attempt to trigger print when loaded (doesn't always work for PDF blobs)
    // windowRef.onload = () => windowRef.print(); 
  }
}
