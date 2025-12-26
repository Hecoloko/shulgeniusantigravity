import { useState } from "react";
import { Button } from "@/components/ui/button";
import { 
  Popover, 
  PopoverContent, 
  PopoverTrigger 
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Link2, Copy, ExternalLink, Check, QrCode, Download } from "lucide-react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";

interface CampaignLinkButtonProps {
  campaignId: string;
  campaignName: string;
  shulSlug: string;
}

export function CampaignLinkButton({ campaignId, campaignName, shulSlug }: CampaignLinkButtonProps) {
  const [copied, setCopied] = useState(false);
  const [showQR, setShowQR] = useState(false);

  // Build the public campaign URL
  const baseUrl = window.location.origin;
  const campaignUrl = `${baseUrl}/s/${shulSlug}/campaign/${campaignId}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(campaignUrl);
      setCopied(true);
      toast.success('Campaign link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast.error('Failed to copy link');
    }
  };

  const handleOpen = () => {
    window.open(campaignUrl, '_blank');
  };

  const handleDownloadQR = () => {
    const svg = document.getElementById(`qr-${campaignId}`);
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();

    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx?.drawImage(img, 0, 0);
      const pngFile = canvas.toDataURL("image/png");
      const downloadLink = document.createElement("a");
      downloadLink.download = `${campaignName.replace(/\s+/g, '-')}-qr.png`;
      downloadLink.href = pngFile;
      downloadLink.click();
    };

    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          <Link2 className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        <div className="space-y-3">
          <div>
            <h4 className="font-medium text-sm mb-1">Campaign Link</h4>
            <p className="text-xs text-muted-foreground">
              Share this link to direct donors to "{campaignName}"
            </p>
          </div>
          
          <div className="flex gap-2">
            <Input 
              value={campaignUrl} 
              readOnly 
              className="text-xs h-9"
            />
            <Button 
              size="sm" 
              variant="outline" 
              className="shrink-0 h-9"
              onClick={handleCopy}
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>

          <div className="flex gap-2">
            <Button 
              size="sm" 
              className="flex-1"
              onClick={handleCopy}
            >
              <Copy className="h-4 w-4 mr-2" />
              Copy
            </Button>
            <Button 
              size="sm" 
              variant="outline"
              onClick={handleOpen}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Open
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowQR(!showQR)}
            >
              <QrCode className="h-4 w-4" />
            </Button>
          </div>

          {showQR && (
            <div className="border-t pt-3 mt-3">
              <div className="flex flex-col items-center gap-3">
                <div className="bg-white p-3 rounded-lg">
                  <QRCodeSVG
                    id={`qr-${campaignId}`}
                    value={campaignUrl}
                    size={150}
                    level="H"
                    includeMargin
                  />
                </div>
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={handleDownloadQR}
                  className="w-full"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download QR Code
                </Button>
              </div>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
