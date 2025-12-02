import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Plus, FileDown, Edit2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { SeatingGrid } from "@/components/seating/SeatingGrid";
import { AssignSeatDialog } from "@/components/seating/AssignSeatDialog";

const SeatingBuilder = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [chartName, setChartName] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [selectedSeat, setSelectedSeat] = useState<string | null>(null);

  const { data: chart, isLoading: chartLoading } = useQuery({
    queryKey: ["seating-chart", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("seating_charts")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;
      setChartName(data.name);
      return data;
    },
  });

  const { data: assignments } = useQuery({
    queryKey: ["seat-assignments", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("seat_assignments")
        .select("*, people(*)")
        .eq("seating_chart_id", id);

      if (error) throw error;
      return data;
    },
  });

  const updateChartMutation = useMutation({
    mutationFn: async (updates: any) => {
      const { error } = await supabase
        .from("seating_charts")
        .update(updates)
        .eq("id", id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seating-chart", id] });
      toast({
        title: "Success",
        description: "Seating chart updated",
      });
    },
  });

  const addRowMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("seating_charts")
        .update({ rows: (chart?.rows || 0) + 1 })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seating-chart", id] });
    },
  });

  const addColumnMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("seating_charts")
        .update({ columns: (chart?.columns || 0) + 1 })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seating-chart", id] });
    },
  });

  const saveName = () => {
    updateChartMutation.mutate({ name: chartName });
    setEditingName(false);
  };

  if (chartLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-card">
        <div className="container mx-auto p-4 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate("/seating")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            {editingName ? (
              <div className="flex items-center gap-2">
                <Input
                  value={chartName}
                  onChange={(e) => setChartName(e.target.value)}
                  onBlur={saveName}
                  onKeyDown={(e) => e.key === "Enter" && saveName()}
                  className="text-xl font-bold w-64"
                  autoFocus
                />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold">{chartName}</h1>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditingName(true)}
                >
                  <Edit2 className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline">
              <FileDown className="mr-2 h-4 w-4" />
              EXPORT
            </Button>
            <Button className="bg-primary">SAVE</Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto p-6">
        <div className="mb-4 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => addRowMutation.mutate()}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Row
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => addColumnMutation.mutate()}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Column
          </Button>
        </div>

        <SeatingGrid
          rows={chart?.rows || 8}
          columns={chart?.columns || 9}
          assignments={assignments || []}
          onSeatClick={setSelectedSeat}
        />
      </div>

      {selectedSeat && (
        <AssignSeatDialog
          open={!!selectedSeat}
          onOpenChange={() => setSelectedSeat(null)}
          seatLabel={selectedSeat}
          chartId={id!}
          currentAssignment={assignments?.find((a) => a.seat_label === selectedSeat)}
        />
      )}
    </div>
  );
};

export default SeatingBuilder;
