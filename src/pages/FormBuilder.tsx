import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { FormFieldPalette } from "@/components/forms/FormFieldPalette";
import { FormPreview } from "@/components/forms/FormPreview";

interface FormField {
  id: string;
  field_type: string;
  field_label: string;
  field_options?: any;
  is_required: boolean;
  display_order: number;
}

const FormBuilder = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");

  const { data: form, isLoading: formLoading } = useQuery({
    queryKey: ["form", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("forms")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;
      setFormName(data.name);
      setFormDescription(data.description || "");
      return data;
    },
  });

  const { data: fields, isLoading: fieldsLoading } = useQuery({
    queryKey: ["form-fields", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("form_fields")
        .select("*")
        .eq("form_id", id)
        .order("display_order");

      if (error) throw error;
      return data as FormField[];
    },
  });

  const saveFormMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("forms")
        .update({ name: formName, description: formDescription })
        .eq("id", id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["form", id] });
      toast({
        title: "Success",
        description: "Form saved successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save form",
        variant: "destructive",
      });
    },
  });

  const addFieldMutation = useMutation({
    mutationFn: async ({
      fieldType,
      fieldLabel,
    }: {
      fieldType: string;
      fieldLabel: string;
    }) => {
      const maxOrder = fields?.length ? Math.max(...fields.map((f) => f.display_order)) : -1;

      const { error } = await supabase.from("form_fields").insert({
        form_id: id,
        field_type: fieldType,
        field_label: fieldLabel,
        display_order: maxOrder + 1,
        is_required: false,
      });

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["form-fields", id] });
    },
  });

  const deleteFieldMutation = useMutation({
    mutationFn: async (fieldId: string) => {
      const { error } = await supabase.from("form_fields").delete().eq("id", fieldId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["form-fields", id] });
    },
  });

  if (formLoading || fieldsLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-card">
        <div className="container mx-auto p-4 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate("/forms")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-2xl font-bold">Edit form</h1>
          </div>
          <Button onClick={() => saveFormMutation.mutate()} className="bg-primary">
            SAVE
          </Button>
        </div>
      </div>

      <Tabs defaultValue="editor" className="container mx-auto p-6">
        <TabsList>
          <TabsTrigger value="editor">EDITOR</TabsTrigger>
          <TabsTrigger value="preview">PREVIEW</TabsTrigger>
        </TabsList>

        <TabsContent value="editor" className="mt-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="space-y-2">
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Form Name"
                  className="text-lg font-semibold"
                />
                <Textarea
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Form Description"
                  className="min-h-[60px]"
                />
              </div>

              <div className="space-y-2">
                {fields?.map((field) => (
                  <div
                    key={field.id}
                    className="flex items-center gap-3 p-4 bg-card border rounded-lg hover:shadow-md transition-shadow"
                  >
                    <div className="flex-1">
                      <span className="font-medium">{field.field_label}</span>
                      <span className="text-xs text-muted-foreground ml-2">
                        ({field.field_type})
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => deleteFieldMutation.mutate(field.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}

                {(!fields || fields.length === 0) && (
                  <div className="text-center py-12 text-muted-foreground">
                    Click on field types to add them to your form
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-1">
              <FormFieldPalette onAddField={addFieldMutation.mutate} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="preview" className="mt-6">
          <FormPreview form={form} fields={fields || []} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default FormBuilder;
