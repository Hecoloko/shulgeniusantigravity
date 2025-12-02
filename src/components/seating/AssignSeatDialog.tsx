import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface AssignSeatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seatLabel: string;
  chartId: string;
  currentAssignment?: any;
}

export const AssignSeatDialog = ({
  open,
  onOpenChange,
  seatLabel,
  chartId,
  currentAssignment,
}: AssignSeatDialogProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedPerson, setSelectedPerson] = useState<string>(
    currentAssignment?.person_id || ""
  );
  const [language, setLanguage] = useState<string>(
    currentAssignment?.language || "english"
  );

  const { data: members } = useQuery({
    queryKey: ["members-for-seating"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("people")
        .select("id, first_name, last_name, hebrew_name")
        .order("last_name");

      if (error) throw error;
      return data;
    },
  });

  const assignSeatMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPerson || selectedPerson === "UNASSIGN") {
        // Remove assignment
        if (currentAssignment) {
          const { error } = await supabase
            .from("seat_assignments")
            .delete()
            .eq("id", currentAssignment.id);
          if (error) throw error;
        }
        return;
      }

      const assignment = {
        seating_chart_id: chartId,
        seat_label: seatLabel,
        person_id: selectedPerson,
        language: language,
      };

      if (currentAssignment) {
        const { error } = await supabase
          .from("seat_assignments")
          .update(assignment)
          .eq("id", currentAssignment.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("seat_assignments")
          .insert(assignment);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seat-assignments", chartId] });
      toast({
        title: "Success",
        description: "Seat assignment updated",
      });
      onOpenChange(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update seat assignment",
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-background border">
        <DialogHeader>
          <DialogTitle>Select Seat Assignment</DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="space-y-2">
            <Label>Person</Label>
            <Select value={selectedPerson} onValueChange={setSelectedPerson}>
              <SelectTrigger className="bg-background">
                <SelectValue placeholder="Select person or guest" />
              </SelectTrigger>
              <SelectContent className="bg-background border z-50">
                <SelectItem value="UNASSIGN">Unassign</SelectItem>
                {members?.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.first_name} {member.last_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Language</Label>
            <RadioGroup value={language} onValueChange={setLanguage}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="english" id="english" />
                <Label htmlFor="english" className="font-normal cursor-pointer">
                  English
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="hebrew" id="hebrew" />
                <Label htmlFor="hebrew" className="font-normal cursor-pointer">
                  Hebrew
                </Label>
              </div>
            </RadioGroup>
            <p className="text-xs text-muted-foreground mt-2">
              Please note, hebrew names will only show if the person has a hebrew name
              saved
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            CANCEL
          </Button>
          <Button onClick={() => assignSeatMutation.mutate()}>SAVE</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
