-- Create forms table
CREATE TABLE public.forms (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create form_fields table
CREATE TABLE public.form_fields (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  field_type TEXT NOT NULL, -- 'label', 'title', 'first_name', 'last_name', 'email', 'phone', 'radio', 'text', 'textarea', 'number', 'hebrew_name', 'aliyah_name', 'father_name', 'mother_name'
  field_label TEXT NOT NULL,
  field_options JSONB, -- For radio buttons, checkboxes, dropdowns
  is_required BOOLEAN DEFAULT false,
  display_order INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_fields ENABLE ROW LEVEL SECURITY;

-- RLS policies for forms
CREATE POLICY "Users can view forms in their shul"
  ON public.forms FOR SELECT
  USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));

CREATE POLICY "Admins can insert forms in their shul"
  ON public.forms FOR INSERT
  WITH CHECK (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));

CREATE POLICY "Admins can update forms in their shul"
  ON public.forms FOR UPDATE
  USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));

CREATE POLICY "Admins can delete forms in their shul"
  ON public.forms FOR DELETE
  USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));

-- RLS policies for form_fields
CREATE POLICY "Users can view form fields in their shul"
  ON public.form_fields FOR SELECT
  USING (form_id IN (SELECT id FROM public.forms WHERE shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid())));

CREATE POLICY "Admins can insert form fields in their shul"
  ON public.form_fields FOR INSERT
  WITH CHECK (form_id IN (SELECT id FROM public.forms WHERE shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid())));

CREATE POLICY "Admins can update form fields in their shul"
  ON public.form_fields FOR UPDATE
  USING (form_id IN (SELECT id FROM public.forms WHERE shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid())));

CREATE POLICY "Admins can delete form fields in their shul"
  ON public.form_fields FOR DELETE
  USING (form_id IN (SELECT id FROM public.forms WHERE shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid())));

-- Add trigger for updated_at
CREATE TRIGGER update_forms_updated_at
  BEFORE UPDATE ON public.forms
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();