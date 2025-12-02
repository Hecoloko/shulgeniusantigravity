import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Mail, Bell, Save, Info } from "lucide-react";
import { toast } from "sonner";

interface EmailTemplate {
  invoice: string;
  receipt: string;
  yahrzeit: string;
  reminder: string;
}

interface NotificationSettings {
  invoiceEmail: boolean;
  receiptEmail: boolean;
  yahrzeitEmail: boolean;
  reminderEmail: boolean;
  invoiceSms: boolean;
  receiptSms: boolean;
  yahrzeitSms: boolean;
  reminderSms: boolean;
}

export function CommunicationsSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState<EmailTemplate>({
    invoice: "",
    receipt: "",
    yahrzeit: "",
    reminder: "",
  });
  const [notifications, setNotifications] = useState<NotificationSettings>({
    invoiceEmail: true,
    receiptEmail: true,
    yahrzeitEmail: true,
    reminderEmail: true,
    invoiceSms: false,
    receiptSms: false,
    yahrzeitSms: false,
    reminderSms: false,
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) return;

      // Fetch email templates
      const { data: templatesData } = await supabase
        .from('settings')
        .select('setting_value')
        .eq('shul_id', userData.shul_id)
        .eq('setting_key', 'email_templates')
        .single();

      if (templatesData?.setting_value) {
        setTemplates(templatesData.setting_value as any);
      }

      // Fetch notification settings
      const { data: notificationsData } = await supabase
        .from('settings')
        .select('setting_value')
        .eq('shul_id', userData.shul_id)
        .eq('setting_key', 'notification_settings')
        .single();

      if (notificationsData?.setting_value) {
        setNotifications(notificationsData.setting_value as any);
      }
    } catch (error: any) {
      console.error('Error fetching communication settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveTemplates = async () => {
    try {
      setSaving(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) return;

      // Check if setting exists
      const { data: existing } = await supabase
        .from('settings')
        .select('id')
        .eq('shul_id', userData.shul_id)
        .eq('setting_key', 'email_templates')
        .single();

      if (existing) {
        const { error } = await supabase
          .from('settings')
          .update({
            setting_value: templates as any,
          })
          .eq('id', existing.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('settings')
          .insert({
            shul_id: userData.shul_id,
            setting_key: 'email_templates',
            setting_value: templates as any,
          });

        if (error) throw error;
      }

      toast.success('Email templates saved successfully');
    } catch (error: any) {
      console.error('Error saving templates:', error);
      toast.error('Failed to save email templates');
    } finally {
      setSaving(false);
    }
  };

  const saveNotificationSettings = async () => {
    try {
      setSaving(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) return;

      // Check if setting exists
      const { data: existing } = await supabase
        .from('settings')
        .select('id')
        .eq('shul_id', userData.shul_id)
        .eq('setting_key', 'notification_settings')
        .single();

      if (existing) {
        const { error } = await supabase
          .from('settings')
          .update({
            setting_value: notifications as any,
          })
          .eq('id', existing.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('settings')
          .insert({
            shul_id: userData.shul_id,
            setting_key: 'notification_settings',
            setting_value: notifications as any,
          });

        if (error) throw error;
      }

      toast.success('Notification settings saved successfully');
    } catch (error: any) {
      console.error('Error saving notification settings:', error);
      toast.error('Failed to save notification settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Email Templates</CardTitle>
              <CardDescription>
                Customize email templates for automated communications
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Alert className="mb-6">
            <Info className="h-4 w-4" />
            <AlertDescription>
              Use variables like {"{member_name}"}, {"{invoice_number}"}, {"{amount}"}, {"{date}"} to personalize emails
            </AlertDescription>
          </Alert>

          <Tabs defaultValue="invoice">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="invoice">Invoice</TabsTrigger>
              <TabsTrigger value="receipt">Receipt</TabsTrigger>
              <TabsTrigger value="yahrzeit">Yahrzeit</TabsTrigger>
              <TabsTrigger value="reminder">Reminder</TabsTrigger>
            </TabsList>

            <TabsContent value="invoice" className="space-y-4">
              <div className="space-y-2">
                <Label>Invoice Email Template</Label>
                <Textarea
                  value={templates.invoice}
                  onChange={(e) => setTemplates({ ...templates, invoice: e.target.value })}
                  placeholder="Dear {member_name},&#10;&#10;Your invoice #{invoice_number} for ${amount} is now available.&#10;&#10;Thank you!"
                  className="min-h-[200px] font-mono text-sm"
                />
              </div>
            </TabsContent>

            <TabsContent value="receipt" className="space-y-4">
              <div className="space-y-2">
                <Label>Receipt Email Template</Label>
                <Textarea
                  value={templates.receipt}
                  onChange={(e) => setTemplates({ ...templates, receipt: e.target.value })}
                  placeholder="Dear {member_name},&#10;&#10;Thank you for your payment of ${amount} received on {date}.&#10;&#10;Receipt #: {receipt_number}"
                  className="min-h-[200px] font-mono text-sm"
                />
              </div>
            </TabsContent>

            <TabsContent value="yahrzeit" className="space-y-4">
              <div className="space-y-2">
                <Label>Yahrzeit Notification Template</Label>
                <Textarea
                  value={templates.yahrzeit}
                  onChange={(e) => setTemplates({ ...templates, yahrzeit: e.target.value })}
                  placeholder="Dear {member_name},&#10;&#10;This is a reminder that the yahrzeit of {deceased_name} is approaching on {date}.&#10;&#10;May their memory be a blessing."
                  className="min-h-[200px] font-mono text-sm"
                />
              </div>
            </TabsContent>

            <TabsContent value="reminder" className="space-y-4">
              <div className="space-y-2">
                <Label>Payment Reminder Template</Label>
                <Textarea
                  value={templates.reminder}
                  onChange={(e) => setTemplates({ ...templates, reminder: e.target.value })}
                  placeholder="Dear {member_name},&#10;&#10;This is a friendly reminder that invoice #{invoice_number} for ${amount} is due on {due_date}.&#10;&#10;Please let us know if you have any questions."
                  className="min-h-[200px] font-mono text-sm"
                />
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex justify-end pt-4">
            <Button onClick={saveTemplates} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save Templates
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Notification Settings</CardTitle>
              <CardDescription>
                Configure which notifications are sent via email and SMS
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h4 className="font-semibold text-sm">Email Notifications</h4>
                
                <div className="flex items-center justify-between">
                  <Label htmlFor="invoice-email" className="cursor-pointer">Invoice Created</Label>
                  <Switch
                    id="invoice-email"
                    checked={notifications.invoiceEmail}
                    onCheckedChange={(checked) => setNotifications({ ...notifications, invoiceEmail: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="receipt-email" className="cursor-pointer">Payment Received</Label>
                  <Switch
                    id="receipt-email"
                    checked={notifications.receiptEmail}
                    onCheckedChange={(checked) => setNotifications({ ...notifications, receiptEmail: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="yahrzeit-email" className="cursor-pointer">Yahrzeit Reminder</Label>
                  <Switch
                    id="yahrzeit-email"
                    checked={notifications.yahrzeitEmail}
                    onCheckedChange={(checked) => setNotifications({ ...notifications, yahrzeitEmail: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="reminder-email" className="cursor-pointer">Payment Reminder</Label>
                  <Switch
                    id="reminder-email"
                    checked={notifications.reminderEmail}
                    onCheckedChange={(checked) => setNotifications({ ...notifications, reminderEmail: checked })}
                  />
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="font-semibold text-sm">SMS Notifications</h4>
                
                <div className="flex items-center justify-between">
                  <Label htmlFor="invoice-sms" className="cursor-pointer">Invoice Created</Label>
                  <Switch
                    id="invoice-sms"
                    checked={notifications.invoiceSms}
                    onCheckedChange={(checked) => setNotifications({ ...notifications, invoiceSms: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="receipt-sms" className="cursor-pointer">Payment Received</Label>
                  <Switch
                    id="receipt-sms"
                    checked={notifications.receiptSms}
                    onCheckedChange={(checked) => setNotifications({ ...notifications, receiptSms: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="yahrzeit-sms" className="cursor-pointer">Yahrzeit Reminder</Label>
                  <Switch
                    id="yahrzeit-sms"
                    checked={notifications.yahrzeitSms}
                    onCheckedChange={(checked) => setNotifications({ ...notifications, yahrzeitSms: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="reminder-sms" className="cursor-pointer">Payment Reminder</Label>
                  <Switch
                    id="reminder-sms"
                    checked={notifications.reminderSms}
                    onCheckedChange={(checked) => setNotifications({ ...notifications, reminderSms: checked })}
                  />
                </div>
              </div>
            </div>

            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                SMS notifications require a Twilio account. Contact support to set up SMS messaging.
              </AlertDescription>
            </Alert>
          </div>

          <div className="flex justify-end pt-4">
            <Button onClick={saveNotificationSettings} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save Settings
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
