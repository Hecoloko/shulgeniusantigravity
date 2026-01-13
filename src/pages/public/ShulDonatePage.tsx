import { useOutletContext, useSearchParams } from "react-router-dom";
import { DonationForm } from "@/components/payments/DonationForm";
import { Card, CardContent } from "@/components/ui/card";

interface ShulContext {
  shul: {
    id: string;
  };
}

export default function ShulDonatePage() {
  const { shul } = useOutletContext<ShulContext>();
  const [searchParams] = useSearchParams();

  const campaignId = searchParams.get('campaignId') || searchParams.get('campaign') || searchParams.get('campaign_id') || undefined;
  const amount = searchParams.get('amount') || undefined;

  return (
    <div className="py-12">
      <div className="container mx-auto px-4 max-w-2xl">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-primary mb-2">DONATE</h1>
        </div>

        <Card className="border-0 shadow-lg">
          <CardContent className="p-6">
            {shul?.id ? (
              <DonationForm
                shulId={shul.id}
                initialCampaignId={campaignId}
                initialAmount={amount}
              />
            ) : (
              <div className="text-center p-8">Loading...</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
