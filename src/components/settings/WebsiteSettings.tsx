import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Globe, Upload, Save, ExternalLink, CheckCircle, AlertCircle, Info } from "lucide-react";
import { toast } from "sonner";

interface PublicPagesSettings {
  enableDonations: boolean;
  enableEvents: boolean;
  enableMembership: boolean;
}

interface WebsiteSettingsState {
  customDomain: string;
  logoUrl: string;
  siteTitle: string;
  siteDescription: string;
  publicPages: PublicPagesSettings;
}

export function WebsiteSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingToggle, setSavingToggle] = useState<string | null>(null);
  const [shulData, setShulData] = useState<any>(null);
  const [shulId, setShulId] = useState<string | null>(null);
  const [settings, setSettings] = useState<WebsiteSettingsState>({
    customDomain: "",
    logoUrl: "",
    siteTitle: "",
    siteDescription: "",
    publicPages: {
      enableDonations: false,
      enableEvents: false,
      enableMembership: false,
    },
  });

  const fetchSettings = useCallback(async () => {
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

      // Fetch shul data
      const { data: shul } = await supabase
        .from('shuls')
        .select('*')
        .eq('id', userData.shul_id)
        .single();

      if (shul) {
        setShulData(shul);
        const shulSettings = shul.settings as any;
        setSettings({
          customDomain: shul.custom_domain || "",
          logoUrl: shul.logo_url || "",
          siteTitle: shul.name || "",
          siteDescription: "",
          publicPages: shulSettings?.publicPages || {
            enableDonations: false,
            enableEvents: false,
            enableMembership: false,
          },
        });
      }
    } catch (error: any) {
      console.error('Error fetching website settings:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const savePublicPageToggle = async (
    key: keyof PublicPagesSettings, 
    value: boolean
  ) => {
    if (!shulId || savingToggle) return;

    const previousValue = settings.publicPages[key];
    
    // Optimistic update
    const newPublicPages = { ...settings.publicPages, [key]: value };
    setSettings(prev => ({
      ...prev,
      publicPages: newPublicPages,
    }));

    setSavingToggle(key);

    try {
      // First, fetch the current settings from DB to avoid race conditions
      const { data: currentShul, error: fetchError } = await supabase
        .from('shuls')
        .select('settings')
        .eq('id', shulId)
        .single();

      if (fetchError) throw fetchError;

      const currentSettings = currentShul?.settings as any || {};
      const currentPublicPages = currentSettings?.publicPages || {};

      // Merge the new value with current DB state
      const updatedPublicPages = {
        ...currentPublicPages,
        [key]: value,
      };

      const newShulSettings = {
        ...currentSettings,
        publicPages: updatedPublicPages,
      };

      const { error } = await supabase
        .from('shuls')
        .update({ settings: newShulSettings })
        .eq('id', shulId);

      if (error) throw error;

      // Update local state with the merged result
      setShulData((prev: any) => ({
        ...prev,
        settings: newShulSettings,
      }));

      setSettings(prev => ({
        ...prev,
        publicPages: updatedPublicPages,
      }));

      toast.success('Setting updated');
    } catch (error: any) {
      console.error('Error updating setting:', error);
      // Rollback on failure
      setSettings(prev => ({
        ...prev,
        publicPages: { ...prev.publicPages, [key]: previousValue },
      }));
      toast.error('Failed to update setting');
    } finally {
      setSavingToggle(null);
    }
  };

  const saveSettings = async () => {
    if (!shulId) return;

    try {
      setSaving(true);

      // Fetch current DB state to preserve publicPages
      const { data: currentShul, error: fetchError } = await supabase
        .from('shuls')
        .select('settings')
        .eq('id', shulId)
        .single();

      if (fetchError) throw fetchError;

      const currentSettings = currentShul?.settings as any || {};

      // Preserve publicPages from DB, only update other settings
      const newSettings = {
        ...currentSettings,
        // Keep publicPages as they are in DB (they're saved immediately)
      };

      const { error } = await supabase
        .from('shuls')
        .update({
          custom_domain: settings.customDomain,
          logo_url: settings.logoUrl,
          name: settings.siteTitle,
          settings: newSettings,
        })
        .eq('id', shulId);

      if (error) throw error;
      toast.success('Website settings saved successfully');
      fetchSettings();
    } catch (error: any) {
      console.error('Error saving website settings:', error);
      toast.error('Failed to save website settings');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}-${Date.now()}.${fileExt}`;
      const filePath = `logos/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('shul-assets')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('shul-assets')
        .getPublicUrl(filePath);

      setSettings({ ...settings, logoUrl: publicUrl });
      toast.success('Logo uploaded successfully');
    } catch (error: any) {
      console.error('Error uploading logo:', error);
      toast.error('Failed to upload logo');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const publicSiteUrl = shulData?.slug 
    ? `${window.location.origin}/s/${shulData.slug}` 
    : null;

  return (
    <div className="space-y-6">
      {/* Public Site Preview */}
      {publicSiteUrl && (
        <Card className="shadow-elegant border-l-4 border-l-accent">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-accent" />
              Your Public Website
            </CardTitle>
            <CardDescription>
              Share this link with your community to access your shul's public page
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <Input
                value={publicSiteUrl}
                readOnly
                className="font-mono text-sm bg-muted"
              />
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(publicSiteUrl);
                  toast.success('Link copied to clipboard');
                }}
              >
                Copy
              </Button>
              <Button asChild>
                <a href={publicSiteUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Preview
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Custom Domain</CardTitle>
              <CardDescription>
                Connect your own domain to your shul's website
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>
              Custom domains require DNS configuration. <a href="https://docs.lovable.dev/features/custom-domain" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                View setup guide <ExternalLink className="h-3 w-3" />
              </a>
            </AlertDescription>
          </Alert>

          <div className="space-y-2">
            <Label htmlFor="domain">Domain Name</Label>
            <Input
              id="domain"
              value={settings.customDomain}
              onChange={(e) => setSettings({ ...settings, customDomain: e.target.value })}
              placeholder="www.yourshul.com"
            />
            <p className="text-xs text-muted-foreground">
              Enter your custom domain (e.g., www.yourshul.com)
            </p>
          </div>

          {settings.customDomain && (
            <div className="space-y-2 p-4 bg-muted rounded-lg">
              <h4 className="font-semibold text-sm">DNS Configuration Required:</h4>
              <div className="space-y-1 text-sm">
                <p className="flex items-center gap-2">
                  <span className="font-mono bg-background px-2 py-1 rounded">A Record</span>
                  <span>→</span>
                  <span className="font-mono">185.158.133.1</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Add this A record for both @ (root) and www subdomain
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            {settings.customDomain && shulData?.custom_domain ? (
              <>
                <CheckCircle className="h-4 w-4 text-green-500" />
                <span className="text-sm text-green-500">Domain configured</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">No domain configured</span>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle>Branding</CardTitle>
          <CardDescription>
            Customize your shul's logo and branding
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Shul Logo</Label>
            {settings.logoUrl && (
              <div className="mb-4">
                <img 
                  src={settings.logoUrl} 
                  alt="Shul Logo" 
                  className="h-20 w-auto object-contain border rounded p-2"
                />
              </div>
            )}
            <div className="flex gap-2">
              <Input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
                id="logo-upload"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => document.getElementById('logo-upload')?.click()}
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload Logo
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Recommended: 400x400px, PNG or JPG format
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="site-title">Site Title</Label>
            <Input
              id="site-title"
              value={settings.siteTitle}
              onChange={(e) => setSettings({ ...settings, siteTitle: e.target.value })}
              placeholder="Congregation Beth Israel"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="site-description">Site Description</Label>
            <Textarea
              id="site-description"
              value={settings.siteDescription}
              onChange={(e) => setSettings({ ...settings, siteDescription: e.target.value })}
              placeholder="A warm and welcoming Orthodox community..."
              rows={3}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle>Public Pages</CardTitle>
          <CardDescription>
            Enable or disable public-facing features on your website. Changes save automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="donations" className="cursor-pointer">Online Donations</Label>
              <p className="text-sm text-muted-foreground">
                Allow visitors to make online donations
              </p>
            </div>
            <div className="flex items-center gap-2">
              {savingToggle === 'enableDonations' && (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
              <Switch
                id="donations"
                checked={settings.publicPages.enableDonations}
                disabled={savingToggle !== null}
                onCheckedChange={(checked) => savePublicPageToggle('enableDonations', checked)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="events" className="cursor-pointer">Event Calendar</Label>
              <p className="text-sm text-muted-foreground">
                Display upcoming events and allow registrations
              </p>
            </div>
            <div className="flex items-center gap-2">
              {savingToggle === 'enableEvents' && (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
              <Switch
                id="events"
                checked={settings.publicPages.enableEvents}
                disabled={savingToggle !== null}
                onCheckedChange={(checked) => savePublicPageToggle('enableEvents', checked)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="membership" className="cursor-pointer">Membership Portal</Label>
              <p className="text-sm text-muted-foreground">
                Allow visitors to apply for membership online
              </p>
            </div>
            <div className="flex items-center gap-2">
              {savingToggle === 'enableMembership' && (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
              <Switch
                id="membership"
                checked={settings.publicPages.enableMembership}
                disabled={savingToggle !== null}
                onCheckedChange={(checked) => savePublicPageToggle('enableMembership', checked)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={saveSettings} disabled={saving} size="lg">
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Domain & Branding
        </Button>
      </div>
    </div>
  );
}
