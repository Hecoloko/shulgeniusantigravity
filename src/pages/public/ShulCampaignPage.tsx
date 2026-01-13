import { useState, useEffect } from "react";
import { useParams, useOutletContext } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, Share2, Heart, Clock, TrendingUp, Target } from "lucide-react";
import { toast } from "sonner";
import { DonationModal } from "@/components/campaigns/DonationModal";

interface ShulContext {
  id: string;
  name: string;
  slug: string;
  settings?: {
    primaryColor?: string;
  };
}

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  goal_amount: number | null;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  campaign_type: string | null;
}

interface CampaignStats {
  totalRaised: number;
  donorCount: number;
}

const ShulCampaignPage = () => {
  const { campaignId } = useParams<{ campaignId: string }>();
  const context = useOutletContext<{ shul: ShulContext }>();
  const shul = context?.shul;

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [stats, setStats] = useState<CampaignStats>({ totalRaised: 0, donorCount: 0 });
  const [loading, setLoading] = useState(true);
  const [campaignStatus, setCampaignStatus] = useState<'not_started' | 'active' | 'ended'>('active');
  const [timeRemaining, setTimeRemaining] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  } | null>(null);

  useEffect(() => {
    if (shul?.id && campaignId) {
      fetchCampaign();
    }
  }, [shul?.id, campaignId]);

  // Countdown timer effect - handles start and end dates
  useEffect(() => {
    if (!campaign) return;

    const now = new Date();
    const startDate = campaign.start_date ? new Date(campaign.start_date + 'T00:00:00') : null;
    const endDate = campaign.end_date ? new Date(campaign.end_date + 'T23:59:59') : null;

    const updateCountdown = () => {
      const currentTime = new Date();

      // Check if campaign hasn't started yet
      if (startDate && currentTime < startDate) {
        setCampaignStatus('not_started');
        const diff = startDate.getTime() - currentTime.getTime();

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        setTimeRemaining({ days, hours, minutes, seconds });
        return;
      }

      // Check if campaign has ended
      if (endDate && currentTime > endDate) {
        setCampaignStatus('ended');
        setTimeRemaining(null);
        return;
      }

      // Campaign is active - countdown to end
      setCampaignStatus('active');

      if (endDate) {
        const diff = endDate.getTime() - currentTime.getTime();

        if (diff <= 0) {
          setCampaignStatus('ended');
          setTimeRemaining(null);
          return;
        }

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        setTimeRemaining({ days, hours, minutes, seconds });
      } else {
        // No end date - campaign runs indefinitely
        setTimeRemaining(null);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);

    return () => clearInterval(interval);
  }, [campaign?.start_date, campaign?.end_date]);

  const fetchCampaign = async () => {
    try {
      // Fetch campaign - don't filter by shul_id since campaignId is unique
      // This allows public access without authentication issues
      const { data: campaignData, error: campaignError } = await supabase
        .from('campaigns')
        .select('*')
        .eq('id', campaignId)
        .eq('is_active', true)
        .maybeSingle();

      if (campaignError) {
        console.error('Campaign fetch error:', campaignError);
        throw campaignError;
      }

      if (!campaignData) {
        console.log('Campaign not found or not active');
        setLoading(false);
        return;
      }

      setCampaign(campaignData);

      // Fetch campaign stats (optimized via Server-Side View)
      // We rely on the view 'view_campaign_stats' which aggregates sum and count
      const { data: statsData, error: statsError } = await supabase
        .from('view_campaign_stats' as any) // Cast as any because types aren't generated yet
        .select('total_raised, donor_count')
        .eq('campaign_id', campaignId)
        .maybeSingle();

      if (statsError) {
        console.error('Error fetching campaign stats:', statsError);
        // Fallback or ignore? For now we just log it.
        // If view doesn't exist yet, this will fail.
        // We could implement a fallback, but per instructions we want to FIX the scalability.
      }

      if (statsData) {
        setStats({
          totalRaised: statsData.total_raised || 0,
          donorCount: statsData.donor_count || 0
        });
      } else {
        // If no data returned from view, it means no payments yet
        setStats({ totalRaised: 0, donorCount: 0 });
      }
    } catch (error: any) {
      console.error('Error fetching campaign:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: campaign?.name || 'Campaign',
          text: campaign?.description || `Support ${shul?.name}`,
          url,
        });
      } catch (err) {
        // User cancelled or error
        copyToClipboard(url);
      }
    } else {
      copyToClipboard(url);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Link copied to clipboard!');
  };

  const [showDonateModal, setShowDonateModal] = useState(false);

  const handleDonate = () => {
    setShowDonateModal(true);
  };


  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
        <Target className="h-16 w-16 text-muted-foreground mb-4" />
        <h2 className="text-2xl font-bold mb-2">Fundraiser Not Found</h2>
        <p className="text-muted-foreground">This campaign may have ended or is not available.</p>
      </div>
    );
  }

  const goalAmount = campaign.goal_amount || 0;
  const progressPercent = goalAmount > 0 ? Math.min((stats.totalRaised / goalAmount) * 100, 100) : 0;
  const hasCountdown = timeRemaining !== null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/20">
      {/* Hero Section */}
      <div className="bg-gradient-to-br from-primary via-primary/90 to-primary/80 text-primary-foreground">
        <div className="container mx-auto px-4 py-12 md:py-20">
          <div className="max-w-3xl mx-auto text-center">
            <p className="text-sm uppercase tracking-wider opacity-80 mb-2">
              {shul?.name}
            </p>
            <h1 className="text-3xl md:text-5xl font-bold mb-4">
              {campaign.name}
            </h1>
            {campaign.description && (
              <p className="text-lg opacity-90 max-w-2xl mx-auto">
                {campaign.description}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Stats Section */}
      <div className="container mx-auto px-4 -mt-8 relative z-10">
        <div className="max-w-2xl mx-auto">
          <div className="bg-card rounded-2xl shadow-xl border p-6 md:p-8">
            {/* Amount Raised */}
            <div className="text-center mb-6">
              <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
                Funds Raised
              </p>
              <div className="flex items-center justify-center gap-2">
                <TrendingUp className="h-6 w-6 text-primary" />
                <span className="text-4xl md:text-5xl font-bold text-primary">
                  ${stats.totalRaised.toLocaleString()}
                </span>
              </div>
              {goalAmount > 0 && (
                <p className="text-sm text-muted-foreground mt-2">
                  {progressPercent.toFixed(0)}% of ${goalAmount.toLocaleString()} goal
                </p>
              )}
            </div>

            {/* Progress Bar */}
            {goalAmount > 0 && (
              <div className="mb-8">
                <Progress value={progressPercent} className="h-3" />
              </div>
            )}

            {/* Stats Row */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="text-center p-4 bg-muted/50 rounded-xl">
                <Heart className="h-5 w-5 mx-auto text-rose-500 mb-1" />
                <p className="text-2xl font-bold">{stats.donorCount}</p>
                <p className="text-xs text-muted-foreground">Donors</p>
              </div>
              {goalAmount > 0 && (
                <div className="text-center p-4 bg-muted/50 rounded-xl">
                  <Target className="h-5 w-5 mx-auto text-primary mb-1" />
                  <p className="text-2xl font-bold">${goalAmount.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">Goal</p>
                </div>
              )}
            </div>

            {/* Campaign Status & Countdown */}
            {campaignStatus === 'not_started' && hasCountdown && timeRemaining && (
              <div className="mb-8">
                <div className="flex items-center justify-center gap-2 text-amber-600 mb-3">
                  <Clock className="h-5 w-5" />
                  <span className="text-sm font-medium uppercase tracking-wider">Starts In</span>
                </div>

                <div className="flex justify-center gap-3 md:gap-6">
                  {timeRemaining.days > 0 && (
                    <div className="text-center">
                      <div className="text-3xl md:text-4xl font-bold text-amber-600">
                        {timeRemaining.days}
                      </div>
                      <div className="text-xs uppercase tracking-wider text-muted-foreground">
                        Days
                      </div>
                    </div>
                  )}
                  <div className="text-center">
                    <div className="text-3xl md:text-4xl font-bold text-amber-600">
                      {timeRemaining.hours.toString().padStart(2, '0')}
                    </div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">
                      Hours
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl md:text-4xl font-bold text-amber-600">
                      {timeRemaining.minutes.toString().padStart(2, '0')}
                    </div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">
                      Minutes
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl md:text-4xl font-bold text-amber-600">
                      {timeRemaining.seconds.toString().padStart(2, '0')}
                    </div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">
                      Seconds
                    </div>
                  </div>
                </div>
              </div>
            )}

            {campaignStatus === 'active' && hasCountdown && timeRemaining && (
              <div className="mb-8">
                <div className="flex items-center justify-center gap-2 text-muted-foreground mb-3">
                  <Clock className="h-5 w-5" />
                  <span className="text-sm font-medium uppercase tracking-wider">Time Remaining</span>
                </div>

                <div className="flex justify-center gap-3 md:gap-6">
                  {timeRemaining.days > 0 && (
                    <div className="text-center">
                      <div className="text-3xl md:text-4xl font-bold text-primary">
                        {timeRemaining.days}
                      </div>
                      <div className="text-xs uppercase tracking-wider text-muted-foreground">
                        Days
                      </div>
                    </div>
                  )}
                  <div className="text-center">
                    <div className="text-3xl md:text-4xl font-bold text-primary">
                      {timeRemaining.hours.toString().padStart(2, '0')}
                    </div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">
                      Hours
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl md:text-4xl font-bold text-primary">
                      {timeRemaining.minutes.toString().padStart(2, '0')}
                    </div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">
                      Minutes
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl md:text-4xl font-bold text-primary">
                      {timeRemaining.seconds.toString().padStart(2, '0')}
                    </div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">
                      Seconds
                    </div>
                  </div>
                </div>
              </div>
            )}

            {campaignStatus === 'ended' && (
              <div className="mb-8 text-center p-6 bg-muted/30 rounded-xl border border-border">
                <Heart className="h-8 w-8 mx-auto text-primary mb-2" />
                <p className="text-lg font-semibold text-foreground">Fundraiser Ended</p>
                <p className="text-muted-foreground">All donations are welcome!</p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                size="lg"
                className="flex-1 h-14 text-lg font-semibold bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70"
                onClick={handleDonate}
              >
                <Heart className="h-5 w-5 mr-2" />
                Donate Now
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="flex-1 h-14 text-lg"
                onClick={handleShare}
              >
                <Share2 className="h-5 w-5 mr-2" />
                Share
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Additional Info */}
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-2xl mx-auto text-center text-muted-foreground">
          <p className="text-sm">
            All donations are tax-deductible. A receipt will be sent to your email.
          </p>
        </div>
      </div>
      {/* Donation Modal */}
      {
        campaign && shul && (
          <DonationModal
            open={showDonateModal}
            onOpenChange={setShowDonateModal}
            campaignId={campaign.id}
            campaignName={campaign.name}
            shulSlug={shul.slug}
          />
        )
      }
    </div>
  );
};

export default ShulCampaignPage;
