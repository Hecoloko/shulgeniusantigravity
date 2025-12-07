/**
 * Generates a public payment URL for an invoice
 * URL format: /s/{shul-slug}/pay/{invoice-id}
 */
export function generateInvoicePaymentUrl(
  shulSlug: string,
  invoiceId: string,
  baseUrl?: string
): string {
  const base = baseUrl || window.location.origin;
  return `${base}/s/${shulSlug}/pay/${invoiceId}`;
}

/**
 * Generates a shareable payment link with optional WhatsApp/SMS formatting
 */
export function generatePaymentMessage(
  shulName: string,
  invoiceNumber: string,
  balanceDue: number,
  paymentUrl: string
): string {
  return `Hi! You have an invoice (#${invoiceNumber}) from ${shulName} for $${balanceDue.toFixed(2)}. Pay securely online: ${paymentUrl}`;
}

/**
 * Opens WhatsApp with a pre-filled payment message
 */
export function shareViaWhatsApp(
  phoneNumber: string | null,
  message: string
): void {
  const encodedMessage = encodeURIComponent(message);
  const phone = phoneNumber?.replace(/\D/g, '') || '';
  const url = phone 
    ? `https://wa.me/${phone}?text=${encodedMessage}`
    : `https://wa.me/?text=${encodedMessage}`;
  window.open(url, '_blank');
}

/**
 * Opens SMS with a pre-filled payment message
 */
export function shareViaSMS(
  phoneNumber: string | null,
  message: string
): void {
  const encodedMessage = encodeURIComponent(message);
  const phone = phoneNumber?.replace(/\D/g, '') || '';
  const url = `sms:${phone}?body=${encodedMessage}`;
  window.location.href = url;
}

/**
 * Copies payment link to clipboard
 */
export async function copyPaymentLink(paymentUrl: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(paymentUrl);
    return true;
  } catch (err) {
    console.error('Failed to copy:', err);
    return false;
  }
}
