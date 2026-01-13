import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Mail, Phone, MapPin, Edit, Trash2, MessageSquare, ExternalLink, DollarSign, FileText, Eye, UserPlus, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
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
import { InviteMemberDialog } from "./InviteMemberDialog";
import { SortConfig, SortField } from "./MemberSortMenu";
import { ColumnId } from "./MemberColumnsMenu";

export type SortField =
  | "id" | "member_number"
  | "created_at"
  | "first_name" | "last_name" | "title" | "gender" | "date_of_birth"
  | "spouse_first_name" | "spouse_last_name" | "spouse_title"
  | "email" | "phone" | "cell" | "sms_enabled" | "address" | "city" | "state" | "zip" | "country"
  | "hebrew_name" | "hebrew_last_name" | "kohen_levi_yisroel"
  | "company" | "tags_raw" | "notes"
  | "balance" | "last_donation" | "last_donation_date" | "last_login";

export type SortDirection = "asc" | "desc";

export interface SortConfig {
  key: SortField;
  direction: SortDirection;
}

interface MembersTableProps {
  members: any[];
  visibleColumns: ColumnId[];
  onMemberUpdated: () => void;
  sortConfig: SortConfig;
  onSortChange: (sort: SortConfig) => void;
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
}

export function MembersTable({
  members,
  visibleColumns,
  onMemberUpdated,
  sortConfig,
  onSortChange,
  selectedIds,
  onSelectionChange
}: MembersTableProps) {
  const navigate = useNavigate();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editMember, setEditMember] = useState<any | null>(null);
  const [paymentMember, setPaymentMember] = useState<any | null>(null);
  const [inviteMember, setInviteMember] = useState<any | null>(null);
  const [shulInfo, setShulInfo] = useState<{ slug: string; name: string } | null>(null);

  useEffect(() => {
    const fetchShulInfo = async () => {
      if (members.length > 0 && members[0].shul_id) {
        const { data } = await supabase
          .from('shuls')
          .select('slug, name')
          .eq('id', members[0].shul_id)
          .single();
        if (data) setShulInfo(data);
      }
    };
    fetchShulInfo();
  }, [members]);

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

  const handleSort = (key: SortField) => {
    if (sortConfig.key === key) {
      onSortChange({
        key,
        direction: sortConfig.direction === "asc" ? "desc" : "asc",
      });
    } else {
      const defaultDesc = ["last_donation_date", "last_donation", "balance", "created_at", "last_login"].includes(key);
      onSortChange({
        key,
        direction: defaultDesc ? "desc" : "asc",
      });
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      onSelectionChange(members.map(m => m.id));
    } else {
      onSelectionChange([]);
    }
  };

  const toggleSelection = (id: string) => {
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter(selectedId => selectedId !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const getQuickActions = (member: any): QuickAction[] => {
    const actions: QuickAction[] = [
      {
        label: "View profile",
        icon: <Eye className="h-4 w-4" />,
        onClick: () => navigate(`/members/${member.id}`),
      },
      {
        label: "Edit member",
        icon: <Edit className="h-4 w-4" />,
        onClick: () => setEditMember(member),
      },
      {
        label: "Invite to portal",
        icon: <UserPlus className="h-4 w-4" />,
        onClick: () => setInviteMember(member),
        disabled: !member.email,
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

  const formatCurrency = (amount: number | null) => {
    if (amount === null || amount === undefined) return "-";
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleDateString();
  };

  const SortableHead = ({ label, field, className = "" }: { label: string; field: SortField; className?: string }) => {
    const isSorted = sortConfig.key === field;
    return (
      <TableHead className={`cursor-pointer transition-colors hover:text-foreground ${className}`} onClick={() => handleSort(field)}>
        <div className={`flex items-center gap-1 ${className.includes("text-right") ? "justify-end" : ""}`}>
          {label}
          {isSorted ? (
            sortConfig.direction === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
          ) : (
            <ArrowUpDown className="h-3 w-3 opacity-30" />
          )}
        </div>
      </TableHead>
    );
  };

  return (
    <>
      {/* Mobile View: Card List */}
      <div className="md:hidden space-y-4">
        {members.map((member) => (
          <Card key={member.id} className="p-4 space-y-3">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-medium text-lg">
                  {member.title && <span className="text-muted-foreground mr-1">{member.title}</span>}
                  {member.first_name} {member.last_name}
                </div>
                {member.hebrew_name && <div className="text-sm text-muted-foreground">{member.hebrew_name}</div>}
                <div className="text-xs text-muted-foreground font-mono mt-1">#{member.member_number || member.id.substring(0, 6)}</div>
              </div>
              <Badge variant={member.balance > 0 ? "default" : member.balance < 0 ? "destructive" : "secondary"}>
                ${Math.abs(member.balance || 0).toFixed(2)}
                {member.balance < 0 ? " CR" : ""}
              </Badge>
            </div>

            <div className="space-y-1 text-sm">
              {member.email && (
                <div className="flex items-center gap-2">
                  <Mail className="h-3 w-3 text-muted-foreground" />
                  <span className="truncate">{member.email}</span>
                </div>
              )}
              {(member.mobile || member.phone) && (
                <div className="flex items-center gap-2">
                  <Phone className="h-3 w-3 text-muted-foreground" />
                  <span>{member.mobile || member.phone}</span>
                </div>
              )}
              {member.city && (
                <div className="flex items-center gap-2">
                  <MapPin className="h-3 w-3 text-muted-foreground" />
                  <span>{[member.city, member.state].filter(Boolean).join(", ")}</span>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-between items-center border-t">
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => navigate(`/members/${member.id}`)}>
                  Profile
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPaymentMember(member)}>
                  <DollarSign className="h-4 w-4 mr-1" /> Pay
                </Button>
              </div>
              <QuickActionsDropdown actions={getQuickActions(member)} />
            </div>
          </Card>
        ))}
      </div>

      {/* Desktop View: Table */}
      <Card className="hidden md:block shadow-elegant overflow-hidden">
        {selectedIds.length > 0 && (
          <div className="bg-primary/5 border-b border-primary/10 p-2 flex items-center gap-2">
            <Checkbox
              checked={selectedIds.length > 0 && selectedIds.length === members.length}
              onCheckedChange={(checked) => handleSelectAll(!!checked)}
              aria-label="Select all"
              className="ml-4"
            />
            <span className="text-sm font-medium">{selectedIds.length} selected</span>
            {/* Add Bulk Actions Here if needed inside the table header area */}
          </div>
        )}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[40px]">
                  <Checkbox
                    checked={members.length > 0 && selectedIds.length === members.length}
                    onCheckedChange={(checked) => handleSelectAll(!!checked)}
                    aria-label="Select all"
                  />
                </TableHead>
                {visibleColumns.includes("id") && <SortableHead label="ID" field="member_number" />}
                {visibleColumns.includes("name") && <SortableHead label="Name" field="last_name" />}
                {visibleColumns.includes("gender") && <SortableHead label="Gender" field="gender" />}
                {visibleColumns.includes("contact") && <SortableHead label="Contact" field="email" />}
                {visibleColumns.includes("location") && <SortableHead label="Location" field="state" />}
                {visibleColumns.includes("dob") && <SortableHead label="Date of Birth" field="date_of_birth" />}
                {visibleColumns.includes("spouse") && <SortableHead label="Spouse" field="spouse_last_name" />}
                {visibleColumns.includes("jewish") && <SortableHead label="Jewish Info" field="hebrew_last_name" />}
                {visibleColumns.includes("tags") && <TableHead>Tags</TableHead>}
                {visibleColumns.includes("financials") && <SortableHead label="Last Activity" field="last_donation_date" />}
                {visibleColumns.includes("balance") && <SortableHead label="Balance" field="balance" />}
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => (
                <TableRow key={member.id} className="hover:bg-muted/50" data-state={selectedIds.includes(member.id) ? "selected" : undefined}>

                  <TableCell>
                    <Checkbox
                      checked={selectedIds.includes(member.id)}
                      onCheckedChange={() => toggleSelection(member.id)}
                      aria-label="Select row"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </TableCell>

                  {visibleColumns.includes("id") && (
                    <TableCell>
                      <span className="text-xs text-muted-foreground font-mono">{member.member_number || '-'}</span>
                    </TableCell>
                  )}

                  {visibleColumns.includes("name") && (
                    <TableCell>
                      <div>
                        <button
                          onClick={() => navigate(`/members/${member.id}`)}
                          className="font-medium text-primary hover:underline cursor-pointer text-left"
                        >
                          {member.title && <span className="text-muted-foreground mr-1">{member.title}</span>}
                          {member.first_name} {member.last_name}
                        </button>
                        {member.hebrew_name && visibleColumns.includes("name") && (
                          <div className="text-sm text-muted-foreground">{member.hebrew_name}</div>
                        )}
                      </div>
                    </TableCell>
                  )}

                  {visibleColumns.includes("gender") && (
                    <TableCell>
                      <span className="text-sm capitalize">{member.gender || "-"}</span>
                    </TableCell>
                  )}

                  {visibleColumns.includes("contact") && (
                    <TableCell>
                      <div className="space-y-1">
                        {member.email && (
                          <div className="flex items-center gap-2 text-sm">
                            <Mail className="h-3 w-3 text-muted-foreground" />
                            <span className="truncate max-w-[150px]">{member.email}</span>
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
                  )}

                  {visibleColumns.includes("location") && (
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
                  )}

                  {visibleColumns.includes("dob") && (
                    <TableCell>
                      <span className="text-sm">{member.date_of_birth ? formatDate(member.date_of_birth) : "-"}</span>
                    </TableCell>
                  )}

                  {visibleColumns.includes("spouse") && (
                    <TableCell>
                      {member.spouse_first_name ? (
                        <div className="text-sm">
                          <div>{member.spouse_title} {member.spouse_first_name} {member.spouse_last_name}</div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-sm">-</span>
                      )}
                    </TableCell>
                  )}

                  {visibleColumns.includes("jewish") && (
                    <TableCell>
                      <div className="text-sm space-y-0.5">
                        {member.hebrew_last_name && <div><span className="text-muted-foreground text-xs">Fam:</span> {member.hebrew_last_name}</div>}
                        {member.kohen_levi_yisroel && <Badge variant="outline" className="text-[10px] h-4 px-1">{member.kohen_levi_yisroel}</Badge>}
                      </div>
                    </TableCell>
                  )}

                  {visibleColumns.includes("tags") && (
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {member.company && <Badge variant="secondary" className="text-[10px]">{member.company}</Badge>}
                        {member.tags_raw && member.tags_raw.split(',').map((tag: string) => (
                          <Badge key={tag} variant="outline" className="text-[10px]">{tag.trim()}</Badge>
                        ))}
                      </div>
                    </TableCell>
                  )}

                  {visibleColumns.includes("financials") && (
                    <TableCell>
                      <div className="text-xs space-y-1">
                        {member.last_donation_date && (
                          <div title={`Amount: ${formatCurrency(member.last_donation)}`}>
                            <span className="text-muted-foreground">Donated:</span> {formatDate(member.last_donation_date)}
                          </div>
                        )}
                        {member.last_login && (
                          <div><span className="text-muted-foreground">Login:</span> {formatDate(member.last_login)}</div>
                        )}
                      </div>
                    </TableCell>
                  )}

                  {visibleColumns.includes("balance") && (
                    <TableCell>
                      <Badge variant={member.balance > 0 ? "default" : member.balance < 0 ? "destructive" : "secondary"}>
                        ${Math.abs(member.balance || 0).toFixed(2)}
                        {member.balance < 0 ? " CR" : ""}
                      </Badge>
                    </TableCell>
                  )}

                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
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
        </div >
      </Card >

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

      {
        editMember && (
          <EditMemberDialog
            open={!!editMember}
            onOpenChange={(open) => !open && setEditMember(null)}
            onMemberUpdated={onMemberUpdated}
            member={editMember}
          />
        )
      }

      {
        paymentMember && (
          <BulkPaymentDialog
            open={!!paymentMember}
            onOpenChange={(open) => !open && setPaymentMember(null)}
            onPaymentRecorded={onMemberUpdated}
            preselectedMemberId={paymentMember.id}
          />
        )
      }

      {
        inviteMember && shulInfo && (
          <InviteMemberDialog
            open={!!inviteMember}
            onOpenChange={(open) => !open && setInviteMember(null)}
            member={inviteMember}
            shulSlug={shulInfo.slug}
            shulName={shulInfo.name}
          />
        )
      }
    </>
  );
}
