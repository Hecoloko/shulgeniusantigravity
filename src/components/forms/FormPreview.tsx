import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface FormField {
  id: string;
  field_type: string;
  field_label: string;
  field_options?: any;
  is_required: boolean;
  display_order: number;
}

interface FormPreviewProps {
  form: any;
  fields: FormField[];
}

export const FormPreview = ({ form, fields }: FormPreviewProps) => {
  const renderField = (field: FormField) => {
    const commonProps = {
      id: field.id,
      required: field.is_required,
    };

    switch (field.field_type) {
      case "label":
        return (
          <div className="text-lg font-semibold text-foreground">
            {field.field_label}
          </div>
        );

      case "title":
      case "first_name":
      case "last_name":
      case "first_name_hebrew":
      case "last_name_hebrew":
      case "aliyah_name":
      case "father_name":
      case "mother_name":
      case "email":
      case "phone":
        return (
          <div className="space-y-2">
            <Label htmlFor={field.id}>
              {field.field_label}
              {field.is_required && <span className="text-destructive ml-1">*</span>}
            </Label>
            <Input
              {...commonProps}
              type={field.field_type === "email" ? "email" : "text"}
              placeholder={`Enter ${field.field_label.toLowerCase()}`}
            />
          </div>
        );

      case "address":
        return (
          <div className="space-y-2">
            <Label htmlFor={field.id}>
              {field.field_label}
              {field.is_required && <span className="text-destructive ml-1">*</span>}
            </Label>
            <Textarea
              {...commonProps}
              placeholder={`Enter ${field.field_label.toLowerCase()}`}
              rows={3}
            />
          </div>
        );

      case "date":
        return (
          <div className="space-y-2">
            <Label htmlFor={field.id}>
              {field.field_label}
              {field.is_required && <span className="text-destructive ml-1">*</span>}
            </Label>
            <Input {...commonProps} type="date" />
          </div>
        );

      default:
        return (
          <div className="space-y-2">
            <Label htmlFor={field.id}>
              {field.field_label}
              {field.is_required && <span className="text-destructive ml-1">*</span>}
            </Label>
            <Input {...commonProps} placeholder={field.field_label} />
          </div>
        );
    }
  };

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>{form?.name}</CardTitle>
        {form?.description && <CardDescription>{form.description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-6">
        {fields.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            No fields added yet. Switch to the editor tab to add fields.
          </div>
        ) : (
          fields.map((field) => <div key={field.id}>{renderField(field)}</div>)
        )}
      </CardContent>
    </Card>
  );
};
