import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Upload, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";

export function CSVDataImporter() {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any>(null);
  const [files, setFiles] = useState<{
    people?: File;
    invoices?: File;
    invoice_items?: File;
    payments?: File;
    subscriptions?: File;
    kibbudim?: File;
    line_items?: File;
  }>({});

  const handleFileChange = (key: string, file: File | null) => {
    setFiles(prev => ({ ...prev, [key]: file || undefined }));
  };

  const readFileAsText = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = reject;
      reader.readAsText(file);
    });
  };

  const handleImport = async () => {
    if (Object.keys(files).length === 0) {
      toast.error("Please select at least one CSV file to import");
      return;
    }

    try {
      setLoading(true);
      setResults(null);

      // Read all files
      const csvData: any = {};
      for (const [key, file] of Object.entries(files)) {
        if (file) {
          csvData[key] = await readFileAsText(file);
        }
      }

      // Call import edge function
      const { data, error } = await supabase.functions.invoke('import-csv-data', {
        body: { csvData }
      });

      if (error) throw error;

      setResults(data.results);
      toast.success('Import completed! Check results below.');
    } catch (error: any) {
      console.error('Import error:', error);
      toast.error('Import failed: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="shadow-elegant">
      <CardHeader>
        <CardTitle>Import CSV Data</CardTitle>
        <CardDescription>
          Import historical data from CSV files. Select the files you want to import.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Alert>
          <AlertDescription>
            <strong>Import Order:</strong> Files will be imported in the correct order automatically.
            Make sure your CSV files match the expected format from your previous system.
          </AlertDescription>
        </Alert>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="people">People / Members</Label>
            <input
              id="people"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('people', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.people && (
              <p className="text-xs text-muted-foreground">✓ {files.people.name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="invoices">Invoices</Label>
            <input
              id="invoices"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('invoices', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.invoices && (
              <p className="text-xs text-muted-foreground">✓ {files.invoices.name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="invoice_items">Invoice Line Items</Label>
            <input
              id="invoice_items"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('invoice_items', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.invoice_items && (
              <p className="text-xs text-muted-foreground">✓ {files.invoice_items.name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="payments">Payments</Label>
            <input
              id="payments"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('payments', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.payments && (
              <p className="text-xs text-muted-foreground">✓ {files.payments.name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="subscriptions">Subscriptions</Label>
            <input
              id="subscriptions"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('subscriptions', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.subscriptions && (
              <p className="text-xs text-muted-foreground">✓ {files.subscriptions.name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="kibbudim">Kibbudim / Aliyahs</Label>
            <input
              id="kibbudim"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('kibbudim', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.kibbudim && (
              <p className="text-xs text-muted-foreground">✓ {files.kibbudim.name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="line_items">Line Items (Products)</Label>
            <input
              id="line_items"
              type="file"
              accept=".csv"
              onChange={(e) => handleFileChange('line_items', e.target.files?.[0] || null)}
              disabled={loading}
              className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.line_items && (
              <p className="text-xs text-muted-foreground">✓ {files.line_items.name}</p>
            )}
          </div>
        </div>

        <Button
          onClick={handleImport}
          disabled={loading || Object.keys(files).length === 0}
          className="w-full bg-gradient-primary"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Importing Data...
            </>
          ) : (
            <>
              <Upload className="mr-2 h-4 w-4" />
              Import Data
            </>
          )}
        </Button>

        {results && (
          <div className="space-y-4 pt-4 border-t">
            <h3 className="font-semibold text-lg">Import Results</h3>
            
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.people || 0}</p>
                  <p className="text-xs text-muted-foreground">People</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.campaigns || 0}</p>
                  <p className="text-xs text-muted-foreground">Campaigns</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.items || 0}</p>
                  <p className="text-xs text-muted-foreground">Items</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.invoices || 0}</p>
                  <p className="text-xs text-muted-foreground">Invoices</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.invoice_items || 0}</p>
                  <p className="text-xs text-muted-foreground">Invoice Items</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.payments || 0}</p>
                  <p className="text-xs text-muted-foreground">Payments</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.subscriptions || 0}</p>
                  <p className="text-xs text-muted-foreground">Subscriptions</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.subscription_templates || 0}</p>
                  <p className="text-xs text-muted-foreground">Templates</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.kibbud_types || 0}</p>
                  <p className="text-xs text-muted-foreground">Kibbud Types</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">{results.kibbudim || 0}</p>
                  <p className="text-xs text-muted-foreground">Kibbudim</p>
                </div>
              </div>
            </div>

            {results.errors && results.errors.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <XCircle className="h-5 w-5 text-destructive" />
                  <h4 className="font-medium">Errors ({results.errors.length})</h4>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
                  {results.errors.slice(0, 20).map((error: string, index: number) => (
                    <p key={index} className="text-muted-foreground">• {error}</p>
                  ))}
                  {results.errors.length > 20 && (
                    <p className="text-muted-foreground italic">
                      ... and {results.errors.length - 20} more errors
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
