import { useState, useEffect } from "react";
import { useParams, useOutletContext, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, ArrowLeft, CheckCircle } from "lucide-react";
import { toast } from "sonner";

interface ShulContext {
  shul: {
    id: string;
    name: string;
    slug: string;
  };
}

interface FormField {
  id: string;
  field_type: string;
  field_label: string;
  field_options: any;
  is_required: boolean;
  display_order: number;
}

interface Form {
  id: string;
  name: string;
  description: string | null;
}

export default function ShulFormView() {
  const { formId } = useParams<{ formId: string }>();
  const { shul } = useOutletContext<ShulContext>();
  const navigate = useNavigate();

  const [form, setForm] = useState<Form | null>(null);
  const [fields, setFields] = useState<FormField[]>([]);
  const [values, setValues] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    fetchForm();
  }, [formId]);

  const fetchForm = async () => {
    if (!formId) return;

    const [formRes, fieldsRes] = await Promise.all([
      supabase
        .from('forms')
        .select('id, name, description')
        .eq('id', formId)
        .eq('shul_id', shul.id)
        .eq('is_active', true)
        .single(),
      supabase
        .from('form_fields')
        .select('*')
        .eq('form_id', formId)
        .order('display_order'),
    ]);

    if (formRes.error) {
      console.error('Error fetching form:', formRes.error);
      toast.error("Form not found");
      navigate(`/s/${shul.slug}/forms`);
      return;
    }

    setForm(formRes.data);
    setFields(fieldsRes.data || []);
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate required fields
    for (const field of fields) {
      if (field.is_required && !values[field.id]) {
        toast.error(`Please fill in ${field.field_label}`);
        return;
      }
    }

    setSubmitting(true);

    try {
      // Get current user if logged in (optional)
      const { data: { user } } = await supabase.auth.getUser();

      const submission = {
        form_id: formId,
        shul_id: shul.id,
        person_id: user?.id || null, // If user is logged in, link them
        submission_data: values, // Store the entire form state as JSON
      };

      const { error } = await supabase
        .from('form_submissions')
        .insert(submission);

      if (error) throw error;

      setSubmitted(true);
      toast.success("Form submitted successfully!");
    } catch (error: any) {
      console.error('Form submission error:', error);
      toast.error("Failed to submit form");
    } finally {
      setSubmitting(false);
    }
  };

  const renderField = (field: FormField) => {
    const value = values[field.id] || '';
    const onChange = (val: any) => setValues({ ...values, [field.id]: val });

    switch (field.field_type) {
      case 'text':
      case 'email':
      case 'phone':
      case 'first_name':
      case 'last_name':
        return (
          <Input
            type={field.field_type === 'email' ? 'email' : field.field_type === 'phone' ? 'tel' : 'text'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required={field.is_required}
          />
        );

      case 'textarea':
        return (
          <Textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required={field.is_required}
            rows={4}
          />
        );

      case 'date':
        return (
          <Input
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required={field.is_required}
          />
        );

      case 'number':
        return (
          <Input
            type="number"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required={field.is_required}
          />
        );

      case 'checkbox':
        return (
          <div className="flex items-center space-x-2">
            <Checkbox
              checked={value === true}
              onCheckedChange={(checked) => onChange(checked)}
            />
            <span className="text-sm text-muted-foreground">Yes</span>
          </div>
        );

      case 'select':
        const options = field.field_options?.options || [];
        return (
          <Select value={value} onValueChange={onChange}>
            <SelectTrigger>
              <SelectValue placeholder="Select an option" />
            </SelectTrigger>
            <SelectContent>
              {options.map((opt: string, idx: number) => (
                <SelectItem key={idx} value={opt}>{opt}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case 'address':
        return (
          <div className="space-y-2">
            <Input
              placeholder="Street Address"
              value={value?.street || ''}
              onChange={(e) => onChange({ ...value, street: e.target.value })}
            />
            <div className="grid grid-cols-3 gap-2">
              <Input
                placeholder="City"
                value={value?.city || ''}
                onChange={(e) => onChange({ ...value, city: e.target.value })}
              />
              <Input
                placeholder="State"
                value={value?.state || ''}
                onChange={(e) => onChange({ ...value, state: e.target.value })}
              />
              <Input
                placeholder="ZIP"
                value={value?.zip || ''}
                onChange={(e) => onChange({ ...value, zip: e.target.value })}
              />
            </div>
          </div>
        );

      default:
        return (
          <Input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required={field.is_required}
          />
        );
    }
  };

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="py-12">
        <div className="container mx-auto px-4 max-w-lg">
          <Card>
            <CardContent className="py-12 text-center">
              <CheckCircle className="h-16 w-16 mx-auto mb-4 text-green-500" />
              <h2 className="text-2xl font-bold mb-2">Thank You!</h2>
              <p className="text-muted-foreground mb-6">
                Your form has been submitted successfully.
              </p>
              <Button onClick={() => navigate(`/s/${shul.slug}`)}>
                Return to Home
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="py-12">
      <div className="container mx-auto px-4 max-w-2xl">
        <Button
          variant="ghost"
          onClick={() => navigate(`/s/${shul.slug}/forms`)}
          className="mb-4"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Forms
        </Button>

        <Card>
          <CardHeader>
            <CardTitle>{form?.name}</CardTitle>
            {form?.description && (
              <CardDescription>{form.description}</CardDescription>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {fields.map((field) => (
                <div key={field.id} className="space-y-2">
                  <Label>
                    {field.field_label}
                    {field.is_required && <span className="text-red-500 ml-1">*</span>}
                  </Label>
                  {renderField(field)}
                </div>
              ))}

              {fields.length === 0 && (
                <p className="text-center text-muted-foreground py-4">
                  This form has no fields yet.
                </p>
              )}

              {fields.length > 0 && (
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Submit Form'
                  )}
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
