import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { User, Type, Mail, Phone, Home, Calendar } from "lucide-react";

interface FormFieldPaletteProps {
  onAddField: (field: { fieldType: string; fieldLabel: string }) => void;
}

const fieldTypes = {
  "Headers and labels": [
    { type: "label", label: "Label", icon: Type },
  ],
  "General": [
    { type: "title", label: "Title", icon: Type },
    { type: "first_name", label: "First Name", icon: User },
    { type: "last_name", label: "Last Name", icon: User },
    { type: "first_name_hebrew", label: "First Name (Hebrew)", icon: Type },
    { type: "last_name_hebrew", label: "Last Name (Hebrew)", icon: Type },
    { type: "aliyah_name", label: "Aliyah Name", icon: Type },
    { type: "father_name", label: "Father's Name (Hebrew)", icon: Type },
    { type: "mother_name", label: "Mother's Name (Hebrew)", icon: Type },
    { type: "email", label: "Email", icon: Mail },
    { type: "phone", label: "Phone", icon: Phone },
    { type: "address", label: "Address", icon: Home },
    { type: "date", label: "Date", icon: Calendar },
  ],
};

export const FormFieldPalette = ({ onAddField }: FormFieldPaletteProps) => {
  return (
    <div className="space-y-4">
      {Object.entries(fieldTypes).map(([category, fields]) => (
        <Card key={category}>
          <CardHeader>
            <CardTitle className="text-sm font-medium">{category}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2">
              {fields.map((field) => {
                const Icon = field.icon;
                return (
                  <button
                    key={field.type}
                    onClick={() =>
                      onAddField({
                        fieldType: field.type,
                        fieldLabel: field.label,
                      })
                    }
                    className="flex flex-col items-center gap-2 p-3 rounded-lg border bg-card hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
                  >
                    <Icon className="h-5 w-5" />
                    <span className="text-xs text-center">{field.label}</span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
