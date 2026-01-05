import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Loader2, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useShulContext } from "@/contexts/ShulContext";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface CreateCampaignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCampaignCreated: () => void;
}

export function CreateCampaignDialog({ open, onOpenChange, onCampaignCreated }: CreateCampaignDialogProps) {
  const { activeShulId, activeShul, userId, isAdmin } = useShulContext();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  // Refactored Campaign Types
  const [campaignType, setCampaignType] = useState<"bucket" | "drive">("bucket");

  const [goalAmount, setGoalAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isActive, setIsActive] = useState(true);

  const resetForm = () => {
    setName("");
    setDescription("");
    setCampaignType("bucket");
    setGoalAmount("");
    setStartDate("");
    setEndDate("");
    setIsActive(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name) {
      toast.error("Please enter a campaign name");
      return;
    }

    // Validation Rules
    if (campaignType === 'drive') {
      const hasGoal = !!goalAmount && parseFloat(goalAmount) > 0;
      const hasEndDate = !!endDate;

      if (!hasGoal && !hasEndDate) {
        toast.error("Drive campaigns must have a Goal Amount OR an End Date (or both).");
        return;
      }
    }

    try {
      setLoading(true);

      // CRITICAL: Use activeShulId from context - this is the single source of truth
      if (!activeShulId) {
        throw new Error("No active shul context - cannot create campaign");
      }

      if (!userId) {
        throw new Error("Not authenticated");
      }

      const campaignData = {
        shul_id: activeShulId,
        name,
        description: description || null,
        campaign_type: campaignType,
        goal_amount: goalAmount ? parseFloat(goalAmount) : null,
        start_date: startDate || null,
        end_date: endDate || null,
        is_active: isActive
      };

      const { error } = await supabase
        .from('campaigns')
        .insert(campaignData);

      if (error) throw error;

      toast.success("Campaign created successfully");
      resetForm();
      onOpenChange(false);
      onCampaignCreated();
    } catch (error: any) {
      console.error('Error creating campaign:', error);
      toast.error(error.message || "Failed to create campaign");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create New Campaign</DialogTitle>
          <DialogDescription>
            Create a fundraising campaign or ongoing allocation
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Campaign Name *</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={campaignType === 'bucket' ? "e.g., General Fund" : "e.g., Annual Dinner 2024"}
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Campaign description"
              disabled={loading}
              rows={2}
            />
          </div>

          <div className="space-y-4 border rounded-md p-3 bg-muted/20">
            <div className="space-y-2">
              <Label htmlFor="campaign_type">Campaign Type</Label>
              <Select value={campaignType} onValueChange={(v) => setCampaignType(v as "bucket" | "drive")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bucket">
                    <span className="font-medium">Bucket</span>
                    <span className="block text-xs text-muted-foreground">Ongoing designation (Building Fund, Membership)</span>
                  </SelectItem>
                  <SelectItem value="drive">
                    <span className="font-medium">Drive</span>
                    <span className="block text-xs text-muted-foreground">Goal/Time-bound (Charidy, Dinner, Raffle)</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {campaignType === 'drive' && (
              <Alert variant="default" className="bg-blue-50 border-blue-200 text-blue-900 py-2">
                <AlertDescription className="text-xs">
                  Drives require a <strong>Goal Amount</strong> or an <strong>End Date</strong> (or both) to track progress.
                </AlertDescription>
              </Alert>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="goal_amount">Goal Amount {campaignType === 'drive' && <span className="text-muted-foreground text-xs">(Recommended)</span>}</Label>
              <Input
                id="goal_amount"
                type="number"
                step="0.01"
                min="0"
                value={goalAmount}
                onChange={(e) => setGoalAmount(e.target.value)}
                placeholder="0.00"
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end_date">End Date {campaignType === 'drive' && <span className="text-muted-foreground text-xs">(Suggested)</span>}</Label>
              <Input
                id="end_date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start_date">Start Date (Optional)</Label>
              <Input
                id="start_date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={loading}
              />
            </div>
            <div className="flex items-center justify-between pt-8">
              <div className="flex items-center gap-2">
                <Label htmlFor="is_active" className="cursor-pointer">Active</Label>
                <Switch
                  id="is_active"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  disabled={loading}
                />
              </div>
            </div>
          </div>


          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-gradient-primary">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Campaign
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
