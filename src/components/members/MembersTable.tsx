import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Mail, Phone, MapPin, Edit, Trash2, Eye, MessageSquare, ExternalLink, DollarSign, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EditMemberDialog } from "./EditMemberDialog";
import { QuickActionsDropdown, QuickAction } from "@/components/ui/quick-actions-dropdown";
import { BulkPaymentDialog } from "@/components/payments/BulkPaymentDialog";

interface MembersTableProps {
  members: any[];
  onMemberUpdated: () => void;
}

export function MembersTable({ members, onMemberUpdated }: MembersTableProps) {
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editMember, setEditMember] = useState<any | null>(null);
  const [paymentMember, setPaymentMember] = useState<any | null>(null);

  const handleDelete = async () => {
    if (!deleteId) return;
    
    try {
      setDeleting(true);
      const { error } = await supabase
        .from('people')
        .delete()
        .eq('id', deleteId);

      if (error) throw error;

      toast.success("Member deleted successfully");
      onMemberUpdated();
    } catch (error: any) {
      console.error('Error deleting member:', error);
      toast.error("Failed to delete member");
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  const getQuickActions = (member: any): QuickAction[] => {
    const actions: QuickAction[] = [
      {
        label: "View profile",
        icon: <Eye className="h-4 w-4" />,
        onClick: () => window.location.href = `/members/${member.id}`,
      },
      {
        label: "Edit member",
        icon: <Edit className="h-4 w-4" />,
        onClick: () => setEditMember(member),
      },
      {
        label: "Email member",
        icon: <Mail className="h-4 w-4" />,
        onClick: () => {
          if (member.email) {
            window.open(`mailto:${member.email}`, '_blank');
          }
        },
        disabled: !member.email,
      },
      {
        label: "Share to WhatsApp",
        icon: <MessageSquare className="h-4 w-4" />,
        onClick: () => {
          const phone = member.mobile || member.phone;
          if (phone) {
            const cleanPhone = phone.replace(/\D/g, '');
            window.open(`https://wa.me/${cleanPhone}`, '_blank');
          }
        },
        disabled: !member.mobile && !member.phone,
      },
      {
        label: "Text member",
        icon: <Phone className="h-4 w-4" />,
        onClick: () => {
          const phone = member.mobile || member.phone;
          if (phone) {
            const cleanPhone = phone.replace(/\D/g, '');
            window.open(`sms:${cleanPhone}`, '_blank');
          }
        },
        disabled: !member.mobile && !member.phone,
      },
      {
        label: "Text balance to member",
        icon: <FileText className="h-4 w-4" />,
        onClick: () => {
          const phone = member.mobile || member.phone;
          if (phone) {
            const cleanPhone = phone.replace(/\D/g, '');
            const balance = member.balance || 0;
            const message = `Your current balance is $${Math.abs(balance).toFixed(2)}${balance < 0 ? ' (Credit)' : balance > 0 ? ' (Due)' : ''}`;
            window.open(`sms:${cleanPhone}?body=${encodeURIComponent(message)}`, '_blank');
          }
        },
        disabled: !member.mobile && !member.phone,
      },
      {
        label: "Record payment",
        icon: <DollarSign className="h-4 w-4" />,
        onClick: () => setPaymentMember(member),
      },
      {
        label: "Open in new tab",
        icon: <ExternalLink className="h-4 w-4" />,
        onClick: () => window.open(`/members/${member.id}`, '_blank'),
      },
      {
        label: "Delete member",
        icon: <Trash2 className="h-4 w-4" />,
        onClick: () => setDeleteId(member.id),
        destructive: true,
      },
    ];

    return actions;
  };

  return (
    <>
      <Card className="shadow-elegant overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => (
                <TableRow key={member.id} className="hover:bg-muted/50">
                  <TableCell>
                    <div>
                      <div className="font-medium">
                        {member.first_name} {member.last_name}
                      </div>
                      {member.hebrew_name && (
                        <div className="text-sm text-muted-foreground">{member.hebrew_name}</div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      {member.email && (
                        <div className="flex items-center gap-2 text-sm">
                          <Mail className="h-3 w-3 text-muted-foreground" />
                          <span>{member.email}</span>
                        </div>
                      )}
                      {(member.phone || member.mobile) && (
                        <div className="flex items-center gap-2 text-sm">
                          <Phone className="h-3 w-3 text-muted-foreground" />
                          <span>{member.mobile || member.phone}</span>
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {(member.city || member.state) && (
                      <div className="flex items-center gap-2 text-sm">
                        <MapPin className="h-3 w-3 text-muted-foreground" />
                        <span>
                          {[member.city, member.state].filter(Boolean).join(", ")}
                        </span>
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={member.balance > 0 ? "default" : member.balance < 0 ? "destructive" : "secondary"}>
                      ${Math.abs(member.balance || 0).toFixed(2)}
                      {member.balance < 0 ? " CR" : ""}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => window.location.href = `/members/${member.id}`}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setEditMember(member)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <QuickActionsDropdown actions={getQuickActions(member)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this member? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {editMember && (
        <EditMemberDialog 
          open={!!editMember}
          onOpenChange={(open) => !open && setEditMember(null)}
          onMemberUpdated={onMemberUpdated}
          member={editMember}
        />
      )}

      {paymentMember && (
        <BulkPaymentDialog
          open={!!paymentMember}
          onOpenChange={(open) => !open && setPaymentMember(null)}
          onPaymentRecorded={onMemberUpdated}
          preselectedMemberId={paymentMember.id}
        />
      )}
    </>
  );
}
