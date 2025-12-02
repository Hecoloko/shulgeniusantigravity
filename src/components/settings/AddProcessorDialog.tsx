import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

interface AddProcessorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProcessorSaved: () => void;
  editingProcessor?: any;
}

export function AddProcessorDialog({ open, onOpenChange, onProcessorSaved, editingProcessor }: AddProcessorDialogProps) {
  const [loading, setLoading] = useState(false);
  const [processors, setProcessors] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    account_name: "",
    processor_id: "",
    is_active: true,
    api_key_encrypted: "",
  });

  useEffect(() => {
    if (open) {
      fetchProcessors();
      if (editingProcessor) {
        setFormData({
          account_name: editingProcessor.account_name || "",
          processor_id: editingProcessor.processor_id || "",
          is_active: editingProcessor.is_active ?? true,
          api_key_encrypted: "",
        });
      } else {
        setFormData({
          account_name: "",
          processor_id: "",
          is_active: true,
          api_key_encrypted: "",
        });
      }
    }
  }, [open, editingProcessor]);

  const fetchProcessors = async () => {
    try {
      const { data, error } = await supabase
        .from('payment_processors')
        .select('*')
        .order('name');

      if (error) throw error;
      setProcessors(data || []);
    } catch (error: any) {
      console.error('Error fetching processors:', error);
      toast.error('Failed to load processor types');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.account_name || !formData.processor_id) {
      toast.error("Account name and processor type are required");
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

      const payload = {
        account_name: formData.account_name,
        processor_id: formData.processor_id,
        is_active: formData.is_active,
        shul_id: userData.shul_id,
        ...(formData.api_key_encrypted && { api_key_encrypted: formData.api_key_encrypted }),
      };

      if (editingProcessor) {
        const { error } = await supabase
          .from('processor_accounts')
          .update(payload)
          .eq('id', editingProcessor.id);

        if (error) throw error;
        toast.success('Payment processor updated successfully');
      } else {
        const { error } = await supabase
          .from('processor_accounts')
          .insert(payload);

        if (error) throw error;
        toast.success('Payment processor added successfully');
      }

      onProcessorSaved();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Error saving processor:', error);
      toast.error('Failed to save payment processor');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editingProcessor ? 'Edit Payment Processor' : 'Add Payment Processor'}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="account_name">Account Name *</Label>
            <Input
              id="account_name"
              value={formData.account_name}
              onChange={(e) => setFormData({ ...formData, account_name: e.target.value })}
              placeholder="e.g., Main Stripe Account"
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="processor_id">Processor Type *</Label>
            <Select
              value={formData.processor_id}
              onValueChange={(value) => setFormData({ ...formData, processor_id: value })}
              disabled={loading}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select processor type" />
              </SelectTrigger>
              <SelectContent>
                {processors.map((processor) => (
                  <SelectItem key={processor.id} value={processor.id}>
                    {processor.name} ({processor.processor_type})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="api_key">API Key (Optional)</Label>
            <Input
              id="api_key"
              type="password"
              value={formData.api_key_encrypted}
              onChange={(e) => setFormData({ ...formData, api_key_encrypted: e.target.value })}
              placeholder="Enter API key if needed"
              disabled={loading}
            />
            <p className="text-xs text-muted-foreground">
              Leave empty if not required or to keep existing key
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <Switch
              id="is_active"
              checked={formData.is_active}
              onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
              disabled={loading}
            />
            <Label htmlFor="is_active">Active</Label>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-gradient-primary">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingProcessor ? 'Update' : 'Add'} Processor
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
