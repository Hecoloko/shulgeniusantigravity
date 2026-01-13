import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Heart } from "lucide-react";
import { DonationForm } from "@/components/payments/DonationForm";
import { useOutletContext } from "react-router-dom";

interface DonationModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    campaignId: string;
    campaignName: string;
    shulSlug: string;
}

export function DonationModal({ open, onOpenChange, campaignId, campaignName, shulSlug }: DonationModalProps) {
    // We need shulId here. Since this is in public context, we likely have it in context or can look it up.
    // However, ShulCampaignPage has shul context with ID.
    const context = useOutletContext<{ shul: { id: string } }>();
    const shulId = context?.shul?.id;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Heart className="h-5 w-5 text-primary fill-primary" />
                        Support {campaignName}
                    </DialogTitle>
                </DialogHeader>

                <div className="py-2">
                    {shulId ? (
                        <DonationForm
                            shulId={shulId}
                            initialCampaignId={campaignId}
                            embedded={true}
                            onSuccess={() => {
                                // Close modal after success (DonationForm handles success UI differently? 
                                // Actually DonationForm shows success message now.
                                // Maybe close after delay or keep open with success message.)
                            }}
                        />
                    ) : (
                        <div className="text-center text-muted-foreground p-4">Loading configuration...</div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
