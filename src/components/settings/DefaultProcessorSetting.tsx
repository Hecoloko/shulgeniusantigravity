import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { getDefaultProcessor, setDefaultProcessor } from "@/lib/processor-utils";

export function DefaultProcessorSetting() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processors, setProcessors] = useState<any[]>([]);
  const [defaultProcessorId, setDefaultProcessorId] = useState<string>("");
  const [shulId, setShulId] = useState<string | null>(null);
  const [campaignsWithoutProcessor, setCampaignsWithoutProcessor] = useState<any[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) return;
      setShulId(userData.shul_id);

      // Fetch processors
      const { data: processorData, error: procError } = await supabase
        .from('processor_accounts')
        .select(`
          id,
          account_name,
          is_active,
          payment_processors (
            processor_type
          )
        `)
        .eq('shul_id', userData.shul_id)
        .eq('is_active', true)
        .order('account_name');

      if (procError) throw procError;
      setProcessors(processorData || []);

      // Fetch default processor
      const defaultId = await getDefaultProcessor(userData.shul_id);
      setDefaultProcessorId(defaultId || "");

      // Fetch campaigns without processors
      const { data: campaigns } = await supabase
        .from('campaigns')
        .select(`
          id,
          name,
          campaign_processors (
            processor_account_id
          )
        `)
        .eq('shul_id', userData.shul_id)
        .eq('is_active', true);

      const withoutProcessor = (campaigns || []).filter(c => 
        !c.campaign_processors || c.campaign_processors.length === 0
      );
      setCampaignsWithoutProcessor(withoutProcessor);

    } catch (error: any) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load processor settings');
    } finally {
      setLoading(false);
    }
  };

  const handleDefaultChange = async (value: string) => {
    if (!shulId) return;

    try {
      setSaving(true);
      const processorId = value === "none" ? null : value;
      const success = await setDefaultProcessor(shulId, processorId);
      
      if (success) {
        setDefaultProcessorId(value === "none" ? "" : value);
        toast.success('Default processor updated');
      } else {
        toast.error('Failed to update default processor');
      }
    } catch (error: any) {
      console.error('Error updating default processor:', error);
      toast.error('Failed to update default processor');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <Card className="shadow-elegant">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Default Payment Processor
          {defaultProcessorId && <CheckCircle2 className="h-5 w-5 text-green-500" />}
        </CardTitle>
        <CardDescription>
          Set a fallback processor for invoices without a campaign-specific processor
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Default Processor</Label>
          <Select 
            value={defaultProcessorId || "none"} 
            onValueChange={handleDefaultChange}
            disabled={saving || processors.length === 0}
          >
            <SelectTrigger className="w-full max-w-md">
              <SelectValue placeholder="Select default processor" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No default (require campaign assignment)</SelectItem>
              {processors.map((processor) => (
                <SelectItem key={processor.id} value={processor.id}>
                  <span className="flex items-center gap-2">
                    {processor.account_name}
                    <Badge variant="outline" className="capitalize text-xs">
                      {processor.payment_processors?.processor_type}
                    </Badge>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            This processor will be used when an invoice's items don't have a campaign with a linked processor.
          </p>
        </div>

        {!defaultProcessorId && processors.length > 0 && (
          <Alert className="border-amber-500/50 bg-amber-500/10">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <AlertDescription className="text-sm">
              No default processor set. Invoices without campaign-specific processors may not be able to accept online payments.
            </AlertDescription>
          </Alert>
        )}

        {processors.length === 0 && (
          <Alert className="border-destructive/50 bg-destructive/10">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            <AlertDescription className="text-sm">
              No payment processors configured. Add a processor above to enable online payments.
            </AlertDescription>
          </Alert>
        )}

        {campaignsWithoutProcessor.length > 0 && (
          <div className="mt-4 p-3 rounded-lg border border-muted">
            <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Campaigns without assigned processors ({campaignsWithoutProcessor.length})
            </h4>
            <div className="flex flex-wrap gap-2">
              {campaignsWithoutProcessor.slice(0, 5).map(campaign => (
                <Badge key={campaign.id} variant="secondary" className="text-xs">
                  {campaign.name}
                </Badge>
              ))}
              {campaignsWithoutProcessor.length > 5 && (
                <Badge variant="outline" className="text-xs">
                  +{campaignsWithoutProcessor.length - 5} more
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              These campaigns will use the default processor. Assign specific processors in the Campaigns page.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
