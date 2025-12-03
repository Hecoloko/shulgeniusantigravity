import { useState, useEffect } from "react";
import { useOutletContext, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, FileText, ArrowRight } from "lucide-react";

interface ShulContext {
  shul: {
    id: string;
    name: string;
    slug: string;
  };
}

interface Form {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
}

export default function ShulFormsPage() {
  const { shul } = useOutletContext<ShulContext>();
  const [forms, setForms] = useState<Form[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchForms();
  }, [shul.id]);

  const fetchForms = async () => {
    const { data, error } = await supabase
      .from('forms')
      .select('id, name, description, is_active')
      .eq('shul_id', shul.id)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching forms:', error);
    } else {
      setForms(data || []);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="py-12">
      <div className="container mx-auto px-4">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Forms</h1>
          <p className="text-muted-foreground">Complete forms and applications online</p>
        </div>

        {forms.length === 0 ? (
          <Card className="max-w-md mx-auto">
            <CardContent className="py-12 text-center">
              <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-medium mb-2">No Forms Available</h3>
              <p className="text-muted-foreground">
                There are no forms available at this time.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {forms.map((form) => (
              <Card key={form.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    {form.name}
                  </CardTitle>
                  {form.description && (
                    <CardDescription>{form.description}</CardDescription>
                  )}
                </CardHeader>
                <CardContent>
                  <Link to={`/s/${shul.slug}/forms/${form.id}`}>
                    <Button className="w-full" variant="outline">
                      Fill Out Form
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
