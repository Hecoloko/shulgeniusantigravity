import { useState } from "react";
import { Button } from "@/components/ui/button";
import { 
  Popover, 
  PopoverContent, 
  PopoverTrigger 
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Link2, Copy, ExternalLink, Check } from "lucide-react";
import { toast } from "sonner";

interface CampaignLinkButtonProps {
  campaignId: string;
  campaignName: string;
  shulSlug: string;
}

export function CampaignLinkButton({ campaignId, campaignName, shulSlug }: CampaignLinkButtonProps) {
  const [copied, setCopied] = useState(false);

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

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          <Link2 className="h-4 w-4 mr-2" />
          Link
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
              Copy Link
            </Button>
            <Button 
              size="sm" 
              variant="outline"
              onClick={handleOpen}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Preview
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
