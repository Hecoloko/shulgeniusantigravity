import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, Edit, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

const Seating = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deleteChartId, setDeleteChartId] = useState<string | null>(null);

  const { data: charts, isLoading } = useQuery({
    queryKey: ["seating-charts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("seating_charts")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const createChartMutation = useMutation({
    mutationFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const { data: userRecord } = await supabase
        .from("users")
        .select("shul_id")
        .eq("id", userData.user?.id)
        .single();

      const { data, error } = await supabase
        .from("seating_charts")
        .insert({
          shul_id: userRecord?.shul_id,
          name: "New seating chart",
          rows: 8,
          columns: 9,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["seating-charts"] });
      navigate(`/seating/${data.id}`);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create seating chart",
        variant: "destructive",
      });
    },
  });

  const deleteChartMutation = useMutation({
    mutationFn: async (chartId: string) => {
      const { error } = await supabase.from("seating_charts").delete().eq("id", chartId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seating-charts"] });
      toast({
        title: "Success",
        description: "Seating chart deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete seating chart",
        variant: "destructive",
      });
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold">Seating Charts</h1>
            <p className="text-muted-foreground">
              Manage synagogue seating assignments
            </p>
          </div>
          <Button onClick={() => createChartMutation.mutate()}>
            <Plus className="mr-2 h-4 w-4" />
            New Seating Chart
          </Button>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader className="h-24 bg-muted" />
                <CardContent className="h-20 bg-muted/50" />
              </Card>
            ))}
          </div>
        ) : charts && charts.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {charts.map((chart) => (
              <Card key={chart.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <CardTitle>{chart.name}</CardTitle>
                  <CardDescription>
                    {chart.rows} rows × {chart.columns} columns
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/seating/${chart.id}`)}
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteChartId(chart.id)}
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <p className="text-muted-foreground mb-4">No seating charts yet</p>
              <Button onClick={() => createChartMutation.mutate()}>
                <Plus className="mr-2 h-4 w-4" />
                Create Your First Chart
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      <AlertDialog open={!!deleteChartId} onOpenChange={() => setDeleteChartId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Seating Chart</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure? This will delete all seat assignments.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteChartId) deleteChartMutation.mutate(deleteChartId);
                setDeleteChartId(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Seating;
