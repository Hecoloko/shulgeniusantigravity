import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface AddItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onItemSaved: () => void;
  editingItem?: any;
}

export function AddItemDialog({ open, onOpenChange, onItemSaved, editingItem }: AddItemDialogProps) {
  const [loading, setLoading] = useState(false);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [itemType, setItemType] = useState("membership");
  const [price, setPrice] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isTaxable, setIsTaxable] = useState(false);

  useEffect(() => {
    if (open) {
      fetchCampaigns();
      if (editingItem) {
        setName(editingItem.name);
        setDescription(editingItem.description || "");
        setItemType(editingItem.item_type || "membership");
        setPrice(editingItem.price?.toString() || "");
        setCampaignId(editingItem.campaign_id || "");
        setIsActive(editingItem.is_active);
        setIsTaxable(editingItem.is_taxable);
      } else {
        resetForm();
      }
    }
  }, [open, editingItem]);

  const fetchCampaigns = async () => {
    try {
      const { data, error } = await supabase
        .from('campaigns')
        .select('id, name')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setCampaigns(data || []);
    } catch (error: any) {
      console.error('Error fetching campaigns:', error);
    }
  };

  const resetForm = () => {
    setName("");
    setDescription("");
    setItemType("membership");
    setPrice("");
    setCampaignId("");
    setIsActive(true);
    setIsTaxable(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name) {
      toast.error("Please enter an item name");
      return;
    }

    try {
      setLoading(true);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) throw new Error("No shul associated with user");

      let stripeProductId = editingItem?.stripe_product_id;
      let stripePriceId = editingItem?.stripe_price_id;

      // Sync with Stripe (only if price > 0)
      if (price && parseFloat(price) > 0) {
        try {
          const { data: stripeData, error: stripeError } = await supabase.functions.invoke('manage-stripe-product', {
            body: {
              name,
              description,
              unit_amount: parseFloat(price),
              item_id: editingItem?.id
            }
          });

          if (stripeError) {
            console.error('Stripe Sync Error:', stripeError);
            toast.error("Item saved to DB, but failed to sync with Stripe: " + stripeError.message);
          } else if (stripeData?.error) {
            console.error('Stripe Sync Logic Error:', stripeData.error);
            toast.error("Stripe Error: " + stripeData.error);
          } else {
            stripeProductId = stripeData.stripe_product_id;
            stripePriceId = stripeData.stripe_price_id;
            toast.success("Synced with Stripe successfully!");
          }
        } catch (err) {
          console.error('Stripe invocation failed', err);
          // Don't block DB save, just warn
          toast.warning("Could not connect to Stripe to create product.");
        }
      }

      const itemData = {
        shul_id: userData.shul_id,
        name,
        description: description || null,
        item_type: itemType,
        price: price ? parseFloat(price) : null,
        campaign_id: campaignId || null,
        is_active: isActive,
        is_taxable: isTaxable,
        stripe_product_id: stripeProductId,
        stripe_price_id: stripePriceId
      };

      if (editingItem) {
        const { error } = await supabase
          .from('items')
          .update(itemData)
          .eq('id', editingItem.id);

        if (error) throw error;
        toast.success("Item updated successfully");
      } else {
        const { error } = await supabase
          .from('items')
          .insert(itemData);

        if (error) throw error;
        toast.success("Item added successfully");
      }

      onOpenChange(false);
      onItemSaved();
    } catch (error: any) {
      console.error('Error saving item:', error);
      toast.error(error.message || "Failed to save item");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{editingItem ? 'Edit Item' : 'Add New Item'}</DialogTitle>
          <DialogDescription>
            Create billable items for invoices and campaigns
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name *</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Annual Membership"
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description"
              disabled={loading}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="item_type">Type</Label>
              <Select value={itemType} onValueChange={setItemType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="membership">Membership</SelectItem>
                  <SelectItem value="donation">Donation</SelectItem>
                  <SelectItem value="service">Service</SelectItem>
                  <SelectItem value="product">Product</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="price">Price</Label>
              <Input
                id="price"
                type="number"
                step="0.01"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                disabled={loading}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="campaign">Drive / Fund (Optional)</Label>
            <Select value={campaignId || "none"} onValueChange={(value) => setCampaignId(value === "none" ? "" : value)}>
              <SelectTrigger>
                <SelectValue placeholder="Select drive or fund" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No Campaign</SelectItem>
                {campaigns.map(campaign => (
                  <SelectItem key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="is_active">Active</Label>
            <Switch
              id="is_active"
              checked={isActive}
              onCheckedChange={setIsActive}
              disabled={loading}
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="is_taxable">Taxable</Label>
            <Switch
              id="is_taxable"
              checked={isTaxable}
              onCheckedChange={setIsTaxable}
              disabled={loading}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-gradient-primary">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingItem ? 'Update' : 'Add'} Item
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}