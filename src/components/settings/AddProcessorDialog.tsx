import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Lock } from "lucide-react";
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
  const [selectedProcessorType, setSelectedProcessorType] = useState("");
  const [formData, setFormData] = useState({
    account_name: "",
    processor_id: "",
    is_active: true,
    api_key_encrypted: "",
  });
  
  // Cardknox-specific fields
  const [cardknoxIFieldsKey, setCardknoxIFieldsKey] = useState("");
  const [cardknoxApiKey, setCardknoxApiKey] = useState("");
  const [cardknoxSoftwareName, setCardknoxSoftwareName] = useState("ShulGenius");
  const [cardknoxSoftwareVersion, setCardknoxSoftwareVersion] = useState("1.0");

  // Fetch processors on mount
  useEffect(() => {
    fetchProcessors();
  }, []);

  useEffect(() => {
    if (open) {
      if (editingProcessor) {
        setFormData({
          account_name: editingProcessor.account_name || "",
          processor_id: editingProcessor.processor_id || "",
          is_active: editingProcessor.is_active ?? true,
          api_key_encrypted: "",
        });
        const processor = processors.find(p => p.id === editingProcessor.processor_id);
        setSelectedProcessorType(processor?.processor_type || "");
      } else {
        setFormData({
          account_name: "",
          processor_id: "",
          is_active: true,
          api_key_encrypted: "",
        });
        setSelectedProcessorType("");
        setCardknoxIFieldsKey("");
        setCardknoxApiKey("");
        setCardknoxSoftwareName("ShulGenius");
        setCardknoxSoftwareVersion("1.0");
      }
    }
  }, [open, editingProcessor, processors]);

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

    // Validate Cardknox fields
    if (selectedProcessorType === 'cardknox' && !editingProcessor) {
      if (!cardknoxIFieldsKey || !cardknoxApiKey) {
        toast.error("Both Cardknox iFields key and API key are required");
        return;
      }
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
      };

      let processorAccountId: string;

      if (editingProcessor) {
        const { error } = await supabase
          .from('processor_accounts')
          .update(payload)
          .eq('id', editingProcessor.id);

        if (error) throw error;
        processorAccountId = editingProcessor.id;
        toast.success('Payment processor updated successfully');
      } else {
        const { data: newProcessor, error } = await supabase
          .from('processor_accounts')
          .insert(payload)
          .select()
          .single();

        if (error) throw error;
        processorAccountId = newProcessor.id;
        toast.success('Payment processor added successfully');
      }

      // Store encrypted credentials for Cardknox
      if (selectedProcessorType === 'cardknox' && (cardknoxIFieldsKey || cardknoxApiKey)) {
        const credentials = {
          xKey: cardknoxApiKey || undefined, // Transaction key for backend
          xIFieldsKey: cardknoxIFieldsKey || undefined, // Token key for frontend
          xSoftwareName: cardknoxSoftwareName,
          xSoftwareVersion: cardknoxSoftwareVersion
        };

        const { error: credError } = await supabase.functions.invoke('add-processor-credentials', {
          body: {
            processor_account_id: processorAccountId,
            credentials: credentials
          }
        });

        if (credError) {
          console.error('Credential storage error:', credError);
          toast.error('Failed to securely store credentials');
          throw credError;
        }

        toast.success("Credentials securely encrypted and stored");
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

  const handleProcessorChange = (value: string) => {
    setFormData({ ...formData, processor_id: value });
    const processor = processors.find(p => p.id === value);
    setSelectedProcessorType(processor?.processor_type || "");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editingProcessor ? 'Edit Payment Processor' : 'Add Payment Processor'}
          </DialogTitle>
          <DialogDescription>
            Configure payment processor credentials with bank-grade encryption
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Alert>
            <Lock className="h-4 w-4" />
            <AlertDescription>
              All API keys and credentials are encrypted using military-grade encryption before storage
            </AlertDescription>
          </Alert>

          <div className="space-y-2">
            <Label htmlFor="account_name">Account Name *</Label>
            <Input
              id="account_name"
              value={formData.account_name}
              onChange={(e) => setFormData({ ...formData, account_name: e.target.value })}
              placeholder="e.g., Main Cardknox Account"
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="processor_id">Processor Type *</Label>
            <Select
              value={formData.processor_id}
              onValueChange={handleProcessorChange}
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

          {selectedProcessorType === 'cardknox' && (
            <>
              <Alert className="border-amber-500/50 bg-amber-500/10">
                <AlertDescription className="text-sm">
                  <strong>Important:</strong> Both keys must be from the <strong>same</strong> Cardknox/Sola merchant account. 
                  Using keys from different accounts will cause "Signature Invalid" errors.
                </AlertDescription>
              </Alert>

              <div className="space-y-2">
                <Label htmlFor="cardknox_ifields_key">iFields (Token key) *</Label>
                <Input
                  id="cardknox_ifields_key"
                  type="password"
                  value={cardknoxIFieldsKey}
                  onChange={(e) => setCardknoxIFieldsKey(e.target.value)}
                  placeholder="e.g., ifields_youraccountname..."
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  Starts with <code className="bg-muted px-1 rounded">ifields_</code> - used for secure card tokenization
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="cardknox_api_key">API (Transaction key) *</Label>
                <Input
                  id="cardknox_api_key"
                  type="password"
                  value={cardknoxApiKey}
                  onChange={(e) => setCardknoxApiKey(e.target.value)}
                  placeholder="e.g., youraccountname..."
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  Your merchant account key - used for processing payments
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="software_name">Software Name</Label>
                  <Input
                    id="software_name"
                    value={cardknoxSoftwareName}
                    onChange={(e) => setCardknoxSoftwareName(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="software_version">Version</Label>
                  <Input
                    id="software_version"
                    value={cardknoxSoftwareVersion}
                    onChange={(e) => setCardknoxSoftwareVersion(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </>
          )}

          {selectedProcessorType !== 'cardknox' && (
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
          )}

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
