import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import { useShulContext } from "@/contexts/ShulContext";

const memberSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required").max(100),
  last_name: z.string().trim().min(1, "Last name is required").max(100),
  email: z.string().trim().email("Invalid email").max(255).optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional(),
  mobile: z.string().trim().max(20).optional(),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(50).optional(),
  zip: z.string().trim().max(20).optional(),
  notes: z.string().max(2000).optional(),
});

interface AddMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMemberAdded: () => void;
}

export function AddMemberDialog({ open, onOpenChange, onMemberAdded }: AddMemberDialogProps) {
  const { activeShulId, activeShul, userId } = useShulContext();
  const [loading, setLoading] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [sendSms, setSendSms] = useState(false);
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    mobile: "",
    address: "",
    city: "",
    state: "",
    zip: "",
    notes: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      // Validate
      const validatedData = memberSchema.parse(formData);
      setLoading(true);

      // CRITICAL: Use activeShulId from context - this is the single source of truth
      if (!activeShulId) {
        throw new Error("No active shul context - cannot add member");
      }

      if (!userId) {
        throw new Error("Not authenticated");
      }

      // Log for debugging tenant isolation
      console.log('[AddMember] Adding member:', {
        userId,
        activeShulId,
        activeShulName: activeShul?.name,
        memberEmail: validatedData.email
      });

      // Insert member with activeShulId from context
      const { error } = await supabase
        .from('people')
        .insert([{
          shul_id: activeShulId, // Use context, NOT users.shul_id
          first_name: validatedData.first_name,
          last_name: validatedData.last_name,
          email: validatedData.email || null,
          phone: validatedData.phone || null,
          mobile: validatedData.mobile || null,
          address: validatedData.address || null,
          city: validatedData.city || null,
          state: validatedData.state || null,
          zip: validatedData.zip || null,
          notes: validatedData.notes || null,
        }] as any);

      if (error) throw error;

      // Send welcome email if checkbox is checked and email is provided
      if (sendEmail && validatedData.email && activeShul) {
        try {
          const signupUrl = `${window.location.origin}/s/${activeShul.slug}/login?signup=true&email=${encodeURIComponent(validatedData.email)}`;
          await supabase.functions.invoke('send-member-invite', {
            body: {
              memberEmail: validatedData.email,
              memberName: `${validatedData.first_name} ${validatedData.last_name}`,
              shulName: activeShul.name,
              signupUrl: signupUrl,
            }
          });
          toast.success("Welcome email sent to member");
        } catch (emailError) {
          console.error('Error sending welcome email:', emailError);
          toast.warning("Member added but email failed to send");
        }
      }

      // SMS notification placeholder for future implementation
      if (sendSms && validatedData.mobile) {
        console.log('SMS notification would be sent to:', validatedData.mobile);
        // TODO: Implement SMS sending when ready
      }

      toast.success("Member added successfully");
      setFormData({
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        mobile: "",
        address: "",
        city: "",
        state: "",
        zip: "",
        notes: "",
      });
      onOpenChange(false);
      onMemberAdded();
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        toast.error(error.errors[0].message);
      } else {
        console.error('Error adding member:', error);
        toast.error(error.message || "Failed to add member");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add New Member</DialogTitle>
          <DialogDescription>
            Add a new member to your congregation
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="first_name">First Name *</Label>
              <Input
                id="first_name"
                value={formData.first_name}
                onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                required
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">Last Name *</Label>
              <Input
                id="last_name"
                value={formData.last_name}
                onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                disabled={loading}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="mobile">Mobile</Label>
            <Input
              id="mobile"
              type="tel"
              value={formData.mobile}
              onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Address</Label>
            <Input
              id="address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              disabled={loading}
            />
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="state">State</Label>
              <Input
                id="state"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="zip">ZIP Code</Label>
              <Input
                id="zip"
                value={formData.zip}
                onChange={(e) => setFormData({ ...formData, zip: e.target.value })}
                disabled={loading}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={3}
              disabled={loading}
            />
          </div>

          {/* Notification Options */}
          <div className="flex items-center gap-6 pt-2 border-t">
            <div className="flex items-center space-x-2">
              <Checkbox 
                id="sendEmail" 
                checked={sendEmail} 
                onCheckedChange={(checked) => setSendEmail(checked === true)}
                disabled={loading || !formData.email}
              />
              <Label htmlFor="sendEmail" className="text-sm font-normal cursor-pointer">
                Send welcome email
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox 
                id="sendSms" 
                checked={sendSms} 
                onCheckedChange={(checked) => setSendSms(checked === true)}
                disabled={loading || !formData.mobile}
              />
              <Label htmlFor="sendSms" className="text-sm font-normal cursor-pointer text-muted-foreground">
                Send SMS (coming soon)
              </Label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-gradient-primary">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add Member
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
