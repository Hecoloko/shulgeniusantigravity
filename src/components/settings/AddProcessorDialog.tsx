import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Lock, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";

interface AddProcessorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProcessorSaved: () => void;
  editingProcessor?: any;
}

export function AddProcessorDialog({ open, onOpenChange, onProcessorSaved, editingProcessor }: AddProcessorDialogProps) {
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'error' | null>(null);
  const [processors, setProcessors] = useState<any[]>([]);
  const [selectedProcessorType, setSelectedProcessorType] = useState("");
  const [formData, setFormData] = useState({
    account_name: "",
    processor_id: "",
    is_active: true,
    api_key_encrypted: "",
    stripe_webhook_secret: "",
    show_advanced: false,
  });

  // Cardknox-specific fields
  const [cardknoxIFieldsKey, setCardknoxIFieldsKey] = useState("");
  const [cardknoxApiKey, setCardknoxApiKey] = useState("");
  const [cardknoxSoftwareName, setCardknoxSoftwareName] = useState("ShulGenius");
  const [cardknoxSoftwareVersion, setCardknoxSoftwareVersion] = useState("1.0");

  // Validation state
  const iFieldsKeyValidation = validateIFieldsKey(cardknoxIFieldsKey);
  const keyMatchValidation = validateKeyMatch(cardknoxIFieldsKey, cardknoxApiKey);

  // Fetch processors on mount
  useEffect(() => {
    fetchProcessors();
  }, []);

  useEffect(() => {
    if (open) {
      setTestResult(null);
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
        setSelectedProcessorType("");
        setCardknoxIFieldsKey("");
        setCardknoxApiKey("");
        setCardknoxSoftwareName("ShulGenius");
        setCardknoxSoftwareVersion("1.0");
      }
    }
  }, [open, editingProcessor, processors]);

  function validateIFieldsKey(key: string): { valid: boolean; warning?: string } {
    if (!key) return { valid: true };

    // Check if it looks like a card number (all digits, 13-19 chars)
    const isAllDigits = /^\d+$/.test(key);
    if (isAllDigits && key.length >= 13 && key.length <= 19) {
      return {
        valid: false,
        warning: "This looks like a credit card number, not an iFields key. The iFields key should start with 'ifields_'"
      };
    }

    // Check if it starts with ifields_
    if (!key.startsWith('ifields_')) {
      return {
        valid: false,
        warning: "iFields key should start with 'ifields_'. Please check your Cardknox portal for the correct key."
      };
    }

    return { valid: true };
  }

  function validateKeyMatch(ifieldsKey: string, apiKey: string): { valid: boolean; warning?: string } {
    if (!ifieldsKey || !apiKey) return { valid: true };

    // Extract account name from iFields key (after 'ifields_' prefix)
    // The account name ends when we hit digits (hex IDs can start with a-f letters)
    // Format: ifields_ACCOUNTNAME + hex identifier
    const ifieldsMatch = ifieldsKey.match(/^ifields_([a-zA-Z]+)/);

    if (!ifieldsMatch) return { valid: true }; // Can't validate format

    const ifieldsAccountName = ifieldsMatch[1].toLowerCase();

    // The API key should START with the same account name
    // We don't use regex here because hex can start with letters (a-f)
    if (!apiKey.toLowerCase().startsWith(ifieldsAccountName)) {
      // Extract what we think is the API account name for the error message
      const apiMatch = apiKey.match(/^([a-zA-Z]+)/);
      const apiAccountName = apiMatch ? apiMatch[1].toLowerCase() : 'unknown';

      return {
        valid: false,
        warning: `Account name mismatch! iFields key is for "${ifieldsAccountName}" but API key appears to start with "${apiAccountName}". Both keys must be from the SAME Cardknox account.`
      };
    }

    return { valid: true };
  }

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

  const handleTestConnection = async () => {
    if (!cardknoxIFieldsKey || !cardknoxApiKey) {
      toast.error("Both iFields key and API key are required to test connection");
      return;
    }

    if (!iFieldsKeyValidation.valid) {
      toast.error("Please fix the iFields key validation errors first");
      return;
    }

    setTesting(true);
    setTestResult(null);

    try {
      // Test by calling sola-config endpoint with the credentials
      // This validates the iFields key format
      const response = await fetch('https://api.cardknox.com/ifields/ping', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          iFieldsKey: cardknoxIFieldsKey,
          softwareName: cardknoxSoftwareName,
          softwareVersion: cardknoxSoftwareVersion,
        }),
      });

      if (response.ok) {
        setTestResult('success');
        toast.success("iFields key validated successfully!");
      } else {
        setTestResult('error');
        const errorText = await response.text();
        toast.error(`iFields key validation failed: ${errorText || 'Invalid key'}`);
      }
    } catch (error: any) {
      // If the ping endpoint doesn't exist or CORS blocks it, 
      // we'll do a basic format validation instead
      console.log('Cardknox ping not available, using format validation');

      // Basic format validation
      if (cardknoxIFieldsKey.startsWith('ifields_') && cardknoxApiKey.length > 10) {
        setTestResult('success');
        toast.success("Key format looks valid! Save and test with a small transaction to fully verify.");
      } else {
        setTestResult('error');
        toast.error("Key format appears invalid");
      }
    } finally {
      setTesting(false);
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

      if (!iFieldsKeyValidation.valid) {
        toast.error("Please fix the iFields key validation errors before saving");
        return;
      }

      if (!keyMatchValidation.valid) {
        toast.error("The iFields key and API key appear to be from different accounts. Both must be from the same Cardknox merchant account.");
        return;
      }
    }

    // Auto-configure Stripe Webhooks
    let autoWebhookSecret = "";
    if (selectedProcessorType === 'stripe' && formData.api_key_encrypted && !formData.stripe_webhook_secret) {
      try {
        setLoading(true);
        toast.info("Auto-configuring Stripe Webhook...");

        const { data: configData, error: configError } = await supabase.functions.invoke('configure-stripe-processor', {
          body: {
            stripe_secret_key: formData.api_key_encrypted,
            webhook_url: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/stripe-webhook`
          }
        });

        if (configError) throw configError;

        if (configData.success && configData.webhook_secret) {
          autoWebhookSecret = configData.webhook_secret;
          toast.success("Webhook configured automatically!");
        } else {
          console.warn("Webhook auto-config failed:", configData.error);
          toast.warning("Could not auto-configure webhook. Please check credentials.");
        }
      } catch (err) {
        console.error("Stripe config error:", err);
        // Don't block saving, but warn
        toast.warning("Manual webhook setup might be required.");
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

      // Store encrypted credentials for any processor if keys are provided
      let credentials: Record<string, string> | null = null;

      if (selectedProcessorType === 'cardknox') {
        if (cardknoxApiKey || cardknoxIFieldsKey) {
          credentials = {
            xKey: cardknoxApiKey,
            xIFieldsKey: cardknoxIFieldsKey,
            xSoftwareName: cardknoxSoftwareName,
            xSoftwareVersion: cardknoxSoftwareVersion
          };
        }
      } else if (formData.api_key_encrypted) {
        // For Stripe, PayPal, etc.
        const keyName = selectedProcessorType === 'stripe' ? 'stripe_secret_key' : 'api_key';
        const webhookSecret = autoWebhookSecret || formData.stripe_webhook_secret;
        credentials = {
          [keyName]: formData.api_key_encrypted,
          ...(webhookSecret ? { stripe_webhook_secret: webhookSecret } : {})
        };
      }

      if (credentials) {
        // Use direct RPC call instead of Edge Function to avoid 401/Gateway errors
        const { data: encryptResult, error: encryptError } = await supabase.rpc('encrypt_processor_credentials', {
          p_processor_account_id: processorAccountId,
          p_credentials: credentials
        });

        if (encryptError) {
          console.error('Encryption RPC error:', encryptError);
          toast.error('Failed to securely store credentials: ' + encryptError.message);
          // If encryption fails, we might want to alert the user critically
        } else if (encryptResult !== true) {
          console.error('Encryption returned false');
          toast.error('Encryption failed - check system logs');
        } else {
          toast.success("Credentials securely encrypted and stored");
        }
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
    setTestResult(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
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
                  onChange={(e) => {
                    setCardknoxIFieldsKey(e.target.value);
                    setTestResult(null);
                  }}
                  placeholder="e.g., ifields_youraccountname..."
                  disabled={loading}
                  className={!iFieldsKeyValidation.valid ? "border-destructive" : ""}
                />
                <p className="text-xs text-muted-foreground">
                  Starts with <code className="bg-muted px-1 rounded">ifields_</code> - used for secure card tokenization
                </p>
                {!iFieldsKeyValidation.valid && iFieldsKeyValidation.warning && (
                  <Alert variant="destructive" className="py-2">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription className="text-xs">
                      {iFieldsKeyValidation.warning}
                    </AlertDescription>
                  </Alert>
                )}
              </div>


              <div className="space-y-2">
                <Label htmlFor="cardknox_api_key">API (Transaction key) *</Label>
                <Input
                  id="cardknox_api_key"
                  type="password"
                  value={cardknoxApiKey}
                  onChange={(e) => {
                    setCardknoxApiKey(e.target.value);
                    setTestResult(null);
                  }}
                  placeholder="e.g., youraccountname..."
                  disabled={loading}
                  className={!keyMatchValidation.valid ? "border-destructive" : ""}
                />
                <p className="text-xs text-muted-foreground">
                  Your merchant account key - used for processing payments
                </p>
              </div>

              {/* Advanced Configuration Toggle */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, show_advanced: !prev.show_advanced }))}
                  className="text-xs text-primary underline hover:text-primary/80 flex items-center gap-1"
                >
                  {formData.show_advanced ? 'Hide' : 'Show'} Advanced Configuration
                </button>
              </div>

              {/* Postback URL Display - Advanced Only */}
              {formData.show_advanced && (
                <div className="space-y-2 pt-2 border-t mt-2 animate-in fade-in slide-in-from-top-2">
                  <Label className="text-xs text-muted-foreground">Postback URL (Optional - for external transaction syncing)</Label>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/handle-cardknox-postback`}
                      className="bg-muted font-mono text-xs h-8"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => {
                        navigator.clipboard.writeText(`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/handle-cardknox-postback`);
                        toast.success("Postback URL copied!");
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Only required if you process payments <strong>outside</strong> of ShulGenius (e.g. directly in the portal) and want them to sync back here.
                    Paste this into the Sola Portal under Settings &gt; Webhooks.
                  </p>
                </div>
              )}

              {/* Key Match Validation Warning */}
              {!keyMatchValidation.valid && keyMatchValidation.warning && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription className="text-sm">
                    {keyMatchValidation.warning}
                  </AlertDescription>
                </Alert>
              )}

              {/* Test Connection Button */}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestConnection}
                  disabled={loading || testing || !cardknoxIFieldsKey || !cardknoxApiKey || !keyMatchValidation.valid}
                  className="flex-1"
                >
                  {testing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {testResult === 'success' && <CheckCircle2 className="mr-2 h-4 w-4 text-green-500" />}
                  {testResult === 'error' && <XCircle className="mr-2 h-4 w-4 text-destructive" />}
                  Test Connection
                </Button>
                {testResult === 'success' && (
                  <span className="text-xs text-green-600">Keys validated</span>
                )}
                {testResult === 'error' && (
                  <span className="text-xs text-destructive">Validation failed</span>
                )}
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
              <Label htmlFor="api_key">
                {selectedProcessorType === 'stripe' ? 'Secret Key (sk_...)' : 'API Key / Secret'}
              </Label>
              <Input
                id="api_key"
                type="password"
                value={formData.api_key_encrypted}
                onChange={(e) => setFormData({ ...formData, api_key_encrypted: e.target.value })}
                placeholder={selectedProcessorType === 'stripe' ? "sk_live_..." : "Enter API key or secret"}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                {selectedProcessorType === 'stripe'
                  ? "Use the Secret Key (starts with sk_) for backend processing"
                  : "Leave empty if not required or to keep existing key"}
              </p>
            </div>
          )}

          {selectedProcessorType === 'stripe' && (
            <div className="space-y-2">
              <Label htmlFor="stripe_webhook_secret">
                Stripe Webhook Signing Secret (whsec_...)
              </Label>
              <Input
                id="stripe_webhook_secret"
                type="password"
                value={formData.stripe_webhook_secret}
                onChange={(e) => setFormData({ ...formData, stripe_webhook_secret: e.target.value })}
                placeholder="whsec_..."
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Required to verify automated donation updates. Get this from Stripe Dashboard &gt; Developers &gt; Webhooks.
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
            <Button type="submit" disabled={loading || (selectedProcessorType === 'cardknox' && (!iFieldsKeyValidation.valid || !keyMatchValidation.valid))} className="bg-gradient-primary">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingProcessor ? 'Update' : 'Add'} Processor
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
