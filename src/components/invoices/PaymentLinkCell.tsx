import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Link, MessageSquare, Phone, Mail, QrCode, Check } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "sonner";
import { generatePaymentMessage, copyPaymentLink } from "@/lib/invoice-utils";

interface PaymentLinkCellProps {
  paymentUrl: string;
  invoiceNumber: string;
  balanceDue: number;
  memberPhone?: string | null;
  memberEmail?: string | null;
  memberName?: string;
  shulName?: string;
}

export function PaymentLinkCell({
  paymentUrl,
  invoiceNumber,
  balanceDue,
  memberPhone,
  memberEmail,
  memberName = "",
  shulName = "our organization",
}: PaymentLinkCellProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const success = await copyPaymentLink(paymentUrl);
    if (success) {
      setCopied(true);
      toast.success("Payment link copied!");
      setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error("Failed to copy link");
    }
  };

  const handleWhatsApp = () => {
    const message = generatePaymentMessage(shulName, invoiceNumber, balanceDue, paymentUrl);
    const cleanPhone = memberPhone?.replace(/\D/g, '') || '';
    const url = cleanPhone 
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const handleSMS = () => {
    const message = generatePaymentMessage(shulName, invoiceNumber, balanceDue, paymentUrl);
    const cleanPhone = memberPhone?.replace(/\D/g, '') || '';
    window.location.href = `sms:${cleanPhone}?body=${encodeURIComponent(message)}`;
  };

  const handleEmail = () => {
    if (!memberEmail) return;
    const subject = `Invoice ${invoiceNumber} - Payment Due`;
    const body = `Hi ${memberName},\n\nYou have an invoice (#${invoiceNumber}) for $${balanceDue.toFixed(2)}.\n\nPay securely online: ${paymentUrl}\n\nThank you!`;
    window.open(`mailto:${memberEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, '_blank');
  };

  const handlePrintQR = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Payment QR Code - Invoice ${invoiceNumber}</title>
          <style>
            body {
              font-family: system-ui, -apple-system, sans-serif;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              margin: 0;
              padding: 20px;
              box-sizing: border-box;
            }
            .container {
              text-align: center;
              max-width: 400px;
            }
            h1 { font-size: 24px; margin-bottom: 8px; }
            p { color: #666; margin: 4px 0; }
            .amount { font-size: 32px; font-weight: bold; color: #16a34a; margin: 16px 0; }
            .qr-container { margin: 24px 0; }
            .url { font-size: 12px; color: #999; word-break: break-all; margin-top: 16px; }
            @media print {
              body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
            }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Invoice #${invoiceNumber}</h1>
            ${memberName ? `<p>For: ${memberName}</p>` : ''}
            <div class="amount">$${balanceDue.toFixed(2)}</div>
            <p>Scan to pay:</p>
            <div class="qr-container" id="qr"></div>
            <p class="url">${paymentUrl}</p>
          </div>
          <script src="https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js"></script>
          <script>
            QRCode.toCanvas(document.createElement('canvas'), '${paymentUrl}', { width: 200 }, function(err, canvas) {
              if (!err) document.getElementById('qr').appendChild(canvas);
              setTimeout(() => window.print(), 500);
            });
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={handleCopy}
        className="h-8 px-2"
      >
        {copied ? (
          <Check className="h-4 w-4 text-green-600" />
        ) : (
          <Copy className="h-4 w-4" />
        )}
      </Button>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 px-2">
            <QrCode className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-4" align="start">
          <div className="flex flex-col items-center gap-3">
            <p className="text-sm font-medium">Scan to pay Invoice #{invoiceNumber}</p>
            <div className="bg-white p-2 rounded-lg">
              <QRCodeSVG value={paymentUrl} size={160} />
            </div>
            <p className="text-lg font-bold text-green-600">${balanceDue.toFixed(2)}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handlePrintQR}>
                Print QR
              </Button>
              <Button variant="outline" size="sm" onClick={handleCopy}>
                {copied ? "Copied!" : "Copy Link"}
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 px-2">
            <Link className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-48 p-2" align="start">
          <div className="flex flex-col gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="justify-start gap-2"
              onClick={handleWhatsApp}
            >
              <MessageSquare className="h-4 w-4" />
              WhatsApp
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="justify-start gap-2"
              onClick={handleSMS}
              disabled={!memberPhone}
            >
              <Phone className="h-4 w-4" />
              SMS
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="justify-start gap-2"
              onClick={handleEmail}
              disabled={!memberEmail}
            >
              <Mail className="h-4 w-4" />
              Email
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
