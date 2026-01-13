import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Play, Clock, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";

export function RecurringBillingManagement() {
  const [processing, setProcessing] = useState(false);
  const [lastRun, setLastRun] = useState<any>(null);

  const handleManualRun = async () => {
    if (!confirm('Manually trigger recurring billing for all due subscriptions?')) return;

    try {
      setProcessing(true);

      const promise = supabase.functions.invoke('process-recurring-billing', {
        body: {}
      }).then(({ data, error }) => {
        if (error) throw error;
        setLastRun({
          timestamp: new Date().toISOString(),
          ...data
        });
        return data;
      });

      toast.promise(promise, {
        loading: 'Running recurring billing...',
        success: (data) => `Processed ${data.processed || 0} subscriptions`,
        error: (err) => err.message || 'Failed to process recurring billing',
      });

      await promise;
    } catch (error: any) {
      console.error('Error running recurring billing:', error);
      // Toast handled by promise
    } finally {
      setProcessing(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'payment_failed':
      case 'error':
        return <XCircle className="h-4 w-4 text-destructive" />;
      case 'skipped':
        return <AlertCircle className="h-4 w-4 text-yellow-500" />;
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success':
        return 'bg-green-500';
      case 'payment_failed':
      case 'error':
        return 'bg-destructive';
      case 'skipped':
        return 'bg-yellow-500';
      default:
        return 'bg-gray-500';
    }
  };

  return (
    <Card className="shadow-elegant">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Recurring Billing Management</CardTitle>
            <CardDescription>
              Manually trigger billing or view automated billing history
            </CardDescription>
          </div>
          <Button
            onClick={handleManualRun}
            disabled={processing}
            className="bg-gradient-primary"
          >
            {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {!processing && <Play className="mr-2 h-4 w-4" />}
            Run Billing Now
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-lg border border-border p-4 bg-muted/30">
          <div className="flex items-start gap-3">
            <Clock className="h-5 w-5 text-primary mt-0.5" />
            <div>
              <h4 className="font-semibold mb-1">Automated Schedule</h4>
              <p className="text-sm text-muted-foreground">
                Recurring billing runs automatically every day at 2:00 AM UTC. The system processes all active subscriptions with due dates of today or earlier.
              </p>
            </div>
          </div>
        </div>

        {lastRun && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold">Last Manual Run</h4>
              <span className="text-sm text-muted-foreground">
                {format(new Date(lastRun.timestamp), 'MMM dd, yyyy h:mm a')}
              </span>
            </div>

            {lastRun.results && lastRun.results.length > 0 && (
              <ScrollArea className="h-[400px] rounded-lg border border-border">
                <div className="p-4 space-y-3">
                  {lastRun.results.map((result: any, index: number) => (
                    <div
                      key={index}
                      className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 border border-border"
                    >
                      <div className="mt-0.5">
                        {getStatusIcon(result.status)}
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm">
                            {result.subscription_id?.slice(0, 8)}...
                          </span>
                          <Badge className={getStatusColor(result.status)}>
                            {result.status}
                          </Badge>
                        </div>

                        {result.amount && (
                          <div className="text-sm text-muted-foreground">
                            Amount: ${result.amount.toFixed(2)}
                          </div>
                        )}

                        {result.next_billing_date && (
                          <div className="text-sm text-muted-foreground">
                            Next billing: {format(new Date(result.next_billing_date), 'MMM dd, yyyy')}
                          </div>
                        )}

                        {result.reason && (
                          <div className="text-sm text-yellow-600">
                            {result.reason}
                          </div>
                        )}

                        {result.error && (
                          <div className="text-sm text-destructive">
                            Error: {result.error}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}

            {lastRun.processed > 0 && (
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-border">
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-600">
                    {lastRun.results.filter((r: any) => r.status === 'success').length}
                  </div>
                  <div className="text-sm text-muted-foreground">Successful</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-yellow-600">
                    {lastRun.results.filter((r: any) => r.status === 'skipped').length}
                  </div>
                  <div className="text-sm text-muted-foreground">Skipped</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-destructive">
                    {lastRun.results.filter((r: any) => r.status === 'payment_failed' || r.status === 'error').length}
                  </div>
                  <div className="text-sm text-muted-foreground">Failed</div>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
