import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, Star } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ManageProcessorsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaignId: string;
  campaignName: string;
  onProcessorsUpdated: () => void;
}

export function ManageProcessorsDialog({ 
  open, 
  onOpenChange, 
  campaignId, 
  campaignName,
  onProcessorsUpdated 
}: ManageProcessorsDialogProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [assignedProcessors, setAssignedProcessors] = useState<any[]>([]);
  const [availableProcessors, setAvailableProcessors] = useState<any[]>([]);
  const [selectedProcessorId, setSelectedProcessorId] = useState<string>("");

  useEffect(() => {
    if (open) {
      fetchData();
    }
  }, [open, campaignId]);

  const fetchData = async () => {
    try {
      setLoading(true);

      // First get the campaign's shul_id for proper isolation
      const { data: campaign, error: campaignError } = await supabase
        .from('campaigns')
        .select('shul_id')
        .eq('id', campaignId)
        .single();

      if (campaignError) throw campaignError;
      if (!campaign?.shul_id) {
        throw new Error('Campaign not found');
      }

      // Fetch assigned processors
      const { data: assigned, error: assignedError } = await supabase
        .from('campaign_processors')
        .select(`
          id,
          is_primary,
          processor_account:processor_accounts(
            id,
            account_name,
            shul_id,
            processor:payment_processors(name, processor_type)
          )
        `)
        .eq('campaign_id', campaignId);

      if (assignedError) throw assignedError;

      // Filter out any processors from other shuls (extra safety)
      const filteredAssigned = (assigned || []).filter(
        (a) => a.processor_account?.shul_id === campaign.shul_id
      );

      // Fetch only processors belonging to this campaign's shul
      const { data: available, error: availableError } = await supabase
        .from('processor_accounts')
        .select(`
          id,
          account_name,
          processor:payment_processors(name, processor_type)
        `)
        .eq('shul_id', campaign.shul_id)
        .eq('is_active', true)
        .order('account_name');

      if (availableError) throw availableError;

      setAssignedProcessors(filteredAssigned);
      setAvailableProcessors(available || []);
    } catch (error: any) {
      console.error('Error fetching processors:', error);
      toast.error('Failed to load payment processors');
    } finally {
      setLoading(false);
    }
  };

  const addProcessor = async () => {
    if (!selectedProcessorId) return;

    try {
      setSaving(true);

      const { error } = await supabase
        .from('campaign_processors')
        .insert({
          campaign_id: campaignId,
          processor_account_id: selectedProcessorId,
          is_primary: assignedProcessors.length === 0 // First one is primary
        });

      if (error) throw error;

      toast.success('Payment processor added to campaign');
      setSelectedProcessorId("");
      fetchData();
      onProcessorsUpdated();
    } catch (error: any) {
      console.error('Error adding processor:', error);
      toast.error('Failed to add payment processor');
    } finally {
      setSaving(false);
    }
  };

  const removeProcessor = async (assignmentId: string) => {
    if (!confirm('Remove this payment processor from the campaign?')) return;

    try {
      const { error } = await supabase
        .from('campaign_processors')
        .delete()
        .eq('id', assignmentId);

      if (error) throw error;

      toast.success('Payment processor removed from campaign');
      fetchData();
      onProcessorsUpdated();
    } catch (error: any) {
      console.error('Error removing processor:', error);
      toast.error('Failed to remove payment processor');
    }
  };

  const setPrimary = async (assignmentId: string) => {
    try {
      // First, set all to not primary
      const { error: clearError } = await supabase
        .from('campaign_processors')
        .update({ is_primary: false })
        .eq('campaign_id', campaignId);

      if (clearError) throw clearError;

      // Then set the selected one to primary
      const { error: setError } = await supabase
        .from('campaign_processors')
        .update({ is_primary: true })
        .eq('id', assignmentId);

      if (setError) throw setError;

      toast.success('Primary payment processor updated');
      fetchData();
      onProcessorsUpdated();
    } catch (error: any) {
      console.error('Error setting primary processor:', error);
      toast.error('Failed to set primary processor');
    }
  };

  const unassignedProcessors = availableProcessors.filter(
    (processor) => !assignedProcessors.some(
      (assigned) => assigned.processor_account?.id === processor.id
    )
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Manage Payment Processors</DialogTitle>
          <DialogDescription>
            Assign payment processors to handle payments for "{campaignName}"
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Add Processor Section */}
            <div className="flex gap-2">
              <Select value={selectedProcessorId} onValueChange={setSelectedProcessorId}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select a payment processor" />
                </SelectTrigger>
                <SelectContent>
                  {unassignedProcessors.map((processor) => (
                    <SelectItem key={processor.id} value={processor.id}>
                      {processor.account_name} ({processor.processor?.processor_type})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button 
                onClick={addProcessor} 
                disabled={!selectedProcessorId || saving}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-2" />
                    Add
                  </>
                )}
              </Button>
            </div>

            {/* Assigned Processors Table */}
            {assignedProcessors.length > 0 ? (
              <div>
                <h4 className="font-semibold mb-2">Assigned Processors</h4>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignedProcessors.map((assignment) => (
                      <TableRow key={assignment.id}>
                        <TableCell className="font-medium">
                          {assignment.processor_account?.account_name}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {assignment.processor_account?.processor?.processor_type}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {assignment.is_primary && (
                            <Badge className="bg-primary">
                              <Star className="h-3 w-3 mr-1" />
                              Primary
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            {!assignment.is_primary && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setPrimary(assignment.id)}
                              >
                                Set Primary
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeProcessor(assignment.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-6 text-muted-foreground">
                No payment processors assigned to this campaign yet.
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
