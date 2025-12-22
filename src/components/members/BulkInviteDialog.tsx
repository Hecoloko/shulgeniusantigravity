import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Send, Users, Mail, Copy, Check, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface BulkInviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: Array<{
    id: string;
    first_name: string;
    last_name: string;
    email: string | null;
  }>;
}

export function BulkInviteDialog({ open, onOpenChange, members }: BulkInviteDialogProps) {
  const [loading, setLoading] = useState(false);
  const [customMessage, setCustomMessage] = useState("");
  const [shulInfo, setShulInfo] = useState<{ slug: string; name: string } | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  // Members with email addresses
  const membersWithEmail = members.filter(m => m.email);
  const membersWithoutEmail = members.filter(m => !m.email);

  useEffect(() => {
    if (open) {
      fetchShulInfo();
      // Select all members with email by default
      setSelectedIds(new Set(membersWithEmail.map(m => m.id)));
    }
  }, [open, members]);

  const fetchShulInfo = async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;

      const { data: userRecord } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', userData.user.id)
        .single();

      if (userRecord?.shul_id) {
        const { data: shul } = await supabase
          .from('shuls')
          .select('slug, name')
          .eq('id', userRecord.shul_id)
          .single();

        if (shul) {
          setShulInfo(shul);
        }
      }
    } catch (error) {
      console.error('Error fetching shul info:', error);
    }
  };

  const signupUrl = shulInfo ? `${window.location.origin}/s/${shulInfo.slug}/login?signup=true` : '';

  const handleToggleAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(membersWithEmail.map(m => m.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleToggleMember = (id: string, checked: boolean) => {
    const newSet = new Set(selectedIds);
    if (checked) {
      newSet.add(id);
    } else {
      newSet.delete(id);
    }
    setSelectedIds(newSet);
  };

  const handleBulkSend = async () => {
    if (selectedIds.size === 0) {
      toast.error("Please select at least one member");
      return;
    }

    if (!shulInfo) {
      toast.error("Unable to determine shul information");
      return;
    }

    setLoading(true);
    let successCount = 0;
    let errorCount = 0;

    const selectedMembers = membersWithEmail.filter(m => selectedIds.has(m.id));

    for (const member of selectedMembers) {
      try {
        const memberSignupUrl = `${window.location.origin}/s/${shulInfo.slug}/login?signup=true&email=${encodeURIComponent(member.email!)}`;

        const { error } = await supabase.functions.invoke('send-member-invite', {
          body: {
            memberEmail: member.email,
            memberName: `${member.first_name} ${member.last_name}`,
            shulName: shulInfo.name,
            signupUrl: memberSignupUrl,
            customMessage: customMessage || undefined,
          }
        });

        if (error) {
          errorCount++;
        } else {
          successCount++;
        }
      } catch (error) {
        errorCount++;
      }
    }

    setLoading(false);
    
    if (successCount > 0) {
      toast.success(`Invitations sent to ${successCount} member(s)`);
    }
    if (errorCount > 0) {
      toast.error(`Failed to send ${errorCount} invitation(s)`);
    }

    onOpenChange(false);
    setCustomMessage("");
  };

  const copySignupLink = async () => {
    try {
      await navigator.clipboard.writeText(signupUrl);
      setCopied(true);
      toast.success("Signup link copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast.error("Failed to copy link");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Bulk Send Portal Invites
          </DialogTitle>
          <DialogDescription>
            Send signup links to multiple members at once. Only members with email addresses can receive invites.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Quick Copy Link */}
          <div className="space-y-2">
            <Label>Member Signup Link</Label>
            <div className="flex gap-2">
              <code className="flex-1 text-xs bg-muted p-2 rounded border overflow-auto">
                {signupUrl || 'Loading...'}
              </code>
              <Button 
                variant={copied ? "default" : "secondary"} 
                size="icon"
                onClick={copySignupLink}
                disabled={!signupUrl}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Share this link directly via WhatsApp, text, or any messaging app.
            </p>
          </div>

          {/* Stats */}
          <div className="flex gap-4 text-sm">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-green-600" />
              <span>{membersWithEmail.length} with email</span>
            </div>
            {membersWithoutEmail.length > 0 && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <AlertCircle className="h-4 w-4" />
                <span>{membersWithoutEmail.length} without email</span>
              </div>
            )}
          </div>

          {/* Member Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Select Members to Invite</Label>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all"
                  checked={selectedIds.size === membersWithEmail.length && membersWithEmail.length > 0}
                  onCheckedChange={handleToggleAll}
                />
                <label htmlFor="select-all" className="text-sm cursor-pointer">
                  Select All ({selectedIds.size}/{membersWithEmail.length})
                </label>
              </div>
            </div>
            
            <ScrollArea className="h-48 border rounded-md p-2">
              {membersWithEmail.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">
                  No members with email addresses
                </p>
              ) : (
                <div className="space-y-2">
                  {membersWithEmail.map(member => (
                    <div key={member.id} className="flex items-center gap-2 p-2 hover:bg-muted/50 rounded">
                      <Checkbox
                        id={member.id}
                        checked={selectedIds.has(member.id)}
                        onCheckedChange={(checked) => handleToggleMember(member.id, checked as boolean)}
                      />
                      <label htmlFor={member.id} className="flex-1 cursor-pointer text-sm">
                        <span className="font-medium">{member.first_name} {member.last_name}</span>
                        <span className="text-muted-foreground ml-2">{member.email}</span>
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>

          {/* Custom Message */}
          <div className="space-y-2">
            <Label htmlFor="customMessage">Custom Message (Optional)</Label>
            <Textarea
              id="customMessage"
              placeholder="Add a personal message to all invitations..."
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
          <Button 
            onClick={handleBulkSend} 
            disabled={loading || selectedIds.size === 0}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Send className="h-4 w-4 mr-2" />
            )}
            Send {selectedIds.size} Invite{selectedIds.size !== 1 ? 's' : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
