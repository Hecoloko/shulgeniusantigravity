import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useShulContext } from "@/contexts/ShulContext";

interface Item {
  id: string;
  name: string;
  price: number | null;
  campaign_id: string | null;
}

interface CreateInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvoiceCreated: () => void;
  preselectedMemberId?: string;
}

export function CreateInvoiceDialog({ open, onOpenChange, onInvoiceCreated, preselectedMemberId }: CreateInvoiceDialogProps) {
  const { activeShulId } = useShulContext();
  const [loading, setLoading] = useState(false);
  const [members, setMembers] = useState<any[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedMember, setSelectedMember] = useState("");
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [lineItems, setLineItems] = useState([
    { item_id: "", description: "", quantity: 1, unit_price: 0 }
  ]);

  useEffect(() => {
    if (open) {
      fetchMembers();
      fetchItems();
      fetchCampaigns();
      const defaultDue = new Date();
      defaultDue.setDate(defaultDue.getDate() + 30);
      setDueDate(defaultDue.toISOString().split('T')[0]);
    }
  }, [open]);

  useEffect(() => {
    if (open && preselectedMemberId && members.length > 0) {
      setSelectedMember(preselectedMemberId);
    }
  }, [open, preselectedMemberId, members]);

  const fetchMembers = async () => {
    try {
      const { data, error } = await supabase
        .from('people')
        .select('id, first_name, last_name, email')
        .order('last_name', { ascending: true });

      if (error) throw error;
      setMembers(data || []);
    } catch (error: any) {
      console.error('Error fetching members:', error);
      toast.error('Failed to load members');
    }
  };

  const fetchItems = async () => {
    try {
      const { data, error } = await supabase
        .from('items')
        .select('id, name, price, campaign_id')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;
      setItems(data || []);
    } catch (error: any) {
      console.error('Error fetching items:', error);
      toast.error('Failed to load items');
    }
  };

  const fetchCampaigns = async () => {
    try {
      const { data, error } = await supabase
        .from('campaigns')
        .select('id, name')
        .order('name');

      if (error) throw error;
      setCampaigns(data || []);
    } catch (error: any) {
      console.error('Error fetching campaigns:', error);
      toast.error('Failed to load campaigns');
    }
  };

  const addLineItem = () => {
    setLineItems([...lineItems, { item_id: "", description: "", quantity: 1, unit_price: 0 }]);
  };

  const removeLineItem = (index: number) => {
    if (lineItems.length > 1) {
      setLineItems(lineItems.filter((_, i) => i !== index));
    }
  };

  const updateLineItem = (index: number, field: string, value: any) => {
    const updated = [...lineItems];

    // If selecting an item from dropdown, populate description and price
    if (field === 'item_id' && value) {
      const selectedItem = items.find(item => item.id === value);
      if (selectedItem) {
        updated[index] = {
          ...updated[index],
          item_id: value,
          description: selectedItem.name,
          unit_price: selectedItem.price || 0
        };
      }
    } else {
      updated[index] = { ...updated[index], [field]: value };
    }

    setLineItems(updated);
  };

  const calculateTotal = () => {
    return lineItems.reduce((sum, item) =>
      sum + (item.quantity * item.unit_price), 0
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedMember) {
      toast.error("Please select a member");
      return;
    }

    if (!selectedCampaign) {
      toast.error("Please select a campaign");
      return;
    }

    if (lineItems.some(item => !item.description || item.unit_price <= 0)) {
      toast.error("Please fill in all line items with valid amounts");
      return;
    }

    try {
      setLoading(true);

      setLoading(true);

      // Get shul_id from context
      if (!activeShulId) throw new Error("No active shul selected");

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Verify user has permission (optional, RLS handles this mostly)
      // but strictly we just need the shul_id for the insert


      // Generate invoice number
      const invoiceNumber = `INV-${Date.now()}`;

      const subtotal = calculateTotal();
      const total = subtotal;

      // Create invoice
      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .insert({
          shul_id: activeShulId,
          person_id: selectedMember,
          invoice_number: invoiceNumber,
          invoice_date: new Date().toISOString().split('T')[0],
          due_date: dueDate || null,
          subtotal,
          total_amount: total,
          balance_due: total,
          amount_paid: 0,
          status: 'sent',
          notes: notes || null,
          campaign_id: selectedCampaign
        })
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice items with campaign_id from the selected item
      const itemsToInsert = lineItems.map(item => {
        const selectedItem = items.find(i => i.id === item.item_id);
        return {
          invoice_id: invoice.id,
          item_id: item.item_id || null,
          campaign_id: selectedItem?.campaign_id || null,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_amount: item.quantity * item.unit_price
        };
      });

      const { error: itemsError } = await supabase
        .from('invoice_items')
        .insert(itemsToInsert);

      if (itemsError) throw itemsError;

      // Send email if checkbox is checked
      if (sendEmail) {
        const member = members.find(m => m.id === selectedMember);
        if (member?.email) {
          try {
            const { error: emailError } = await supabase.functions.invoke('send-invoice-email', {
              body: {
                invoiceId: invoice.id,
                emailType: 'new'
              }
            });

            if (emailError) {
              console.error('Error sending email:', emailError);
              toast.warning("Invoice created but email failed to send");
            } else {
              toast.success(`Invoice created and sent to ${member.email}`);
            }
          } catch (emailErr) {
            console.error('Error invoking email function:', emailErr);
            toast.warning("Invoice created but email failed to send");
          }
        } else {
          toast.success("Invoice created (no email on file)");
        }
      } else {
        toast.success("Invoice created successfully");
      }

      // Log Activity
      try {
        await supabase.from('activity_logs').insert({
          shul_id: activeShulId,
          type: 'invoice',
          status: 'sent',
          person_id: selectedMember,
          entity_type: 'invoice',
          entity_id: invoice.id,
          message: `Created Invoice #${invoice.invoice_number} for $${total.toFixed(2)}`,
          created_by: user.id,
          metadata: {
            invoice_number: invoiceNumber,
            amount: total,
            campaign_id: selectedCampaign
          }
        });
      } catch (logErr) {
        console.error("Log error:", logErr);
      }

      // Reset form
      setSelectedMember("");
      setSelectedCampaign("");
      setDueDate("");
      setNotes("");
      setSendEmail(true);
      setLineItems([{ item_id: "", description: "", quantity: 1, unit_price: 0 }]);

      onOpenChange(false);
      onInvoiceCreated();
    } catch (error: any) {
      console.error('Error creating invoice:', error);
      toast.error(error.message || "Failed to create invoice");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Invoice</DialogTitle>
          <DialogDescription>
            Create an invoice for a member
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="member">Member *</Label>
              <Select value={selectedMember} onValueChange={setSelectedMember} disabled={!!preselectedMemberId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select member" />
                </SelectTrigger>
                <SelectContent>
                  {members.map(member => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.first_name} {member.last_name} {member.email && `(${member.email})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="campaign">Campaign *</Label>
              <Select value={selectedCampaign} onValueChange={setSelectedCampaign} disabled={loading}>
                <SelectTrigger>
                  <SelectValue placeholder="Select campaign" />
                </SelectTrigger>
                <SelectContent>
                  {campaigns.map(campaign => (
                    <SelectItem key={campaign.id} value={campaign.id}>
                      {campaign.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="due_date">Due Date</Label>
              <Input
                id="due_date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notes</Label>
            <Input
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional invoice notes"
              disabled={loading}
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>Line Items</Label>
              <Button type="button" variant="outline" size="sm" onClick={addLineItem}>
                <Plus className="h-4 w-4 mr-2" />
                Add Item
              </Button>
            </div>

            {lineItems.map((item, index) => (
              <div key={index} className="space-y-2 p-3 border rounded-lg">
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Label className="text-xs">Item</Label>
                    <Select
                      value={item.item_id}
                      onValueChange={(value) => updateLineItem(index, 'item_id', value)}
                      disabled={loading}
                    >
                      <SelectTrigger className="bg-background">
                        <SelectValue placeholder="Select item" />
                      </SelectTrigger>
                      <SelectContent className="bg-background border z-50">
                        {items
                          .filter(i => !i.campaign_id || !selectedCampaign || i.campaign_id === selectedCampaign)
                          .map((dbItem) => (
                            <SelectItem key={dbItem.id} value={dbItem.id}>
                              {dbItem.name} - ${(dbItem.price || 0).toFixed(2)}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-24">
                    <Label className="text-xs">Qty</Label>
                    <Input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => updateLineItem(index, 'quantity', parseInt(e.target.value) || 1)}
                      disabled={loading}
                    />
                  </div>
                  <div className="w-32">
                    <Label className="text-xs">Price</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.unit_price}
                      onChange={(e) => updateLineItem(index, 'unit_price', parseFloat(e.target.value) || 0)}
                      disabled={loading}
                    />
                  </div>
                  <div className="w-32">
                    <Label className="text-xs">Total</Label>
                    <div className="h-10 flex items-center font-medium">
                      ${(item.quantity * item.unit_price).toFixed(2)}
                    </div>
                  </div>
                  {lineItems.length > 1 && (
                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeLineItem(index)}
                        disabled={loading}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            <div className="flex justify-between items-center pt-4 border-t">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="sendEmail"
                  checked={sendEmail}
                  onCheckedChange={(checked) => setSendEmail(checked === true)}
                  disabled={loading}
                />
                <Label htmlFor="sendEmail" className="text-sm cursor-pointer">
                  Send invoice email to member
                </Label>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-lg font-semibold">Total:</span>
                <span className="text-2xl font-bold">${calculateTotal().toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-gradient-primary">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Invoice
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
