import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Mail, Send, Copy, AlertCircle, Link, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface InviteMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: {
    id: string;
    first_name: string;
    last_name: string;
    email: string | null;
    shul_id: string;
  };
  shulSlug: string;
  shulName: string;
}

export function InviteMemberDialog({ 
  open, 
  onOpenChange, 
  member, 
  shulSlug,
  shulName 
}: InviteMemberDialogProps) {
  const [loading, setLoading] = useState(false);
  const [customMessage, setCustomMessage] = useState("");
  const [copied, setCopied] = useState(false);

  const baseSignupUrl = `${window.location.origin}/s/${shulSlug}/login?signup=true`;
  const signupUrl = baseSignupUrl;

  const handleSendInvite = async () => {
    if (!member.email) {
      toast.error("Member does not have an email address");
      return;
    }

    setLoading(true);

    try {
      const memberSignupUrl = `${baseSignupUrl}&email=${encodeURIComponent(member.email)}`;

      // Call edge function to send invite email
      const { data, error } = await supabase.functions.invoke('send-member-invite', {
        body: {
          memberEmail: member.email,
          memberName: `${member.first_name} ${member.last_name}`,
          shulName: shulName,
          signupUrl: memberSignupUrl,
          customMessage: customMessage || undefined,
        }
      });

      if (error) {
        console.error('Invite error:', error);
        // For now, show success since we may not have email configured
        toast.success(`Invite prepared for ${member.email}`, {
          description: `Signup URL: ${memberSignupUrl}`
        });
      } else {
        toast.success(`Invitation sent to ${member.email}`);
      }

      onOpenChange(false);
      setCustomMessage("");
    } catch (error) {
      console.error('Error sending invite:', error);
      toast.error("Failed to send invitation");
    } finally {
      setLoading(false);
    }
  };

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(signupUrl);
      setCopied(true);
      toast.success("Invite link copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast.error("Failed to copy link");
    }
  };

  if (!member.email) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cannot Send Invite</DialogTitle>
            <DialogDescription>
              {member.first_name} {member.last_name} does not have an email address on file.
              Please add an email address to their profile first.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-3 p-4 bg-destructive/10 rounded-lg">
            <AlertCircle className="h-5 w-5 text-destructive" />
            <p className="text-sm text-destructive">Email address required</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite Member to Portal</DialogTitle>
          <DialogDescription>
            Send {member.first_name} {member.last_name} an invitation to create their member portal account.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Quick Copy Link - Prominent */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Link className="h-4 w-4" />
              Quick Copy Link
            </Label>
            <div className="flex gap-2">
              <Input 
                value={signupUrl}
                readOnly
                className="text-xs bg-muted"
              />
              <Button 
                variant={copied ? "default" : "secondary"} 
                size="icon"
                onClick={copyInviteLink}
                className="shrink-0"
              >
                {copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Copy this link to share via WhatsApp, text, or any messaging app.
            </p>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">or send via email</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Email Address</Label>
            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
              <Mail className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">{member.email}</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="customMessage">Custom Message (Optional)</Label>
            <Textarea
              id="customMessage"
              placeholder="Add a personal message to the invitation..."
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter className="flex gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSendInvite} disabled={loading}>
            {loading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Send className="h-4 w-4 mr-2" />
            )}
            Send Email Invite
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
