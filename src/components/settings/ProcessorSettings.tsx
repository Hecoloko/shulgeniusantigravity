import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Edit, Trash2, TestTube } from "lucide-react";
import { toast } from "sonner";
import { AddProcessorDialog } from "./AddProcessorDialog";

export function ProcessorSettings() {
  const [loading, setLoading] = useState(true);
  const [processors, setProcessors] = useState<any[]>([]);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingProcessor, setEditingProcessor] = useState<any>(null);
  const [testingProcessor, setTestingProcessor] = useState<string | null>(null);

  const testProcessor = async (processorId: string) => {
    setTestingProcessor(processorId);
    try {
      const { data, error } = await supabase.functions.invoke("test-cardknox-key", {
        body: { processor_account_id: processorId },
      });

      if (error) throw error;

      if (data.keyValid) {
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }

      console.log("Test result:", data);
    } catch (error: any) {
      console.error("Test error:", error);
      toast.error(error.message || "Test failed");
    } finally {
      setTestingProcessor(null);
    }
  };

  useEffect(() => {
    fetchProcessors();
  }, []);

  const fetchProcessors = async () => {
    try {
      // Get current user's shul_id first
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setLoading(false);
        return;
      }

      const { data: userInfo } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', userData.user.id)
        .single();

      if (!userInfo?.shul_id) {
        setLoading(false);
        return;
      }

      // Only fetch Cardknox processors for the current shul
      const { data, error } = await supabase
        .from('processor_accounts')
        .select(`
          *,
          processor:payment_processors!inner(name, processor_type)
        `)
        .eq('shul_id', userInfo.shul_id)
        .eq('processor.processor_type', 'cardknox')
        .order('account_name');

      if (error) throw error;
      setProcessors(data || []);
    } catch (error: any) {
      console.error('Error fetching processors:', error);
      toast.error('Failed to load payment processors');
    } finally {
      setLoading(false);
    }
  };

  const deleteProcessor = async (processorId: string) => {
    if (!confirm('Are you sure you want to delete this payment processor?')) return;

    try {
      const { error } = await supabase
        .from('processor_accounts')
        .delete()
        .eq('id', processorId);

      if (error) throw error;
      toast.success('Payment processor deleted successfully');
      fetchProcessors();
    } catch (error: any) {
      console.error('Error deleting processor:', error);
      toast.error('Failed to delete payment processor');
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
    <>
      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Payment Processors</CardTitle>
              <CardDescription>
                Manage payment processor accounts and link them to campaigns
              </CardDescription>
            </div>
            <Button onClick={() => setShowAddDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Processor
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {processors.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Account Name</TableHead>
                  <TableHead>Processor Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {processors.map((processor) => (
                  <TableRow key={processor.id}>
                    <TableCell className="font-medium">{processor.account_name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {processor.processor?.processor_type || 'Unknown'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className={processor.is_active ? 'bg-green-500' : 'bg-gray-500'}>
                        {processor.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        {processor.processor?.processor_type === 'cardknox' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => testProcessor(processor.id)}
                            disabled={testingProcessor === processor.id}
                            title="Test Transaction Key"
                          >
                            {testingProcessor === processor.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <TestTube className="h-4 w-4 text-blue-500" />
                            )}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingProcessor(processor);
                            setShowAddDialog(true);
                          }}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteProcessor(processor.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12">
              <h3 className="text-lg font-semibold mb-2">No Payment Processors Yet</h3>
              <p className="text-muted-foreground mb-4">
                Add payment processor accounts to enable online payments
              </p>
              <Button onClick={() => setShowAddDialog(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Add Processor
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <AddProcessorDialog
        open={showAddDialog}
        onOpenChange={(open) => {
          setShowAddDialog(open);
          if (!open) setEditingProcessor(null);
        }}
        onProcessorSaved={fetchProcessors}
        editingProcessor={editingProcessor}
      />
    </>
  );
}
