-- Create seating_charts table
CREATE TABLE public.seating_charts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  rows INTEGER NOT NULL DEFAULT 8,
  columns INTEGER NOT NULL DEFAULT 9,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create seat_assignments table
CREATE TABLE public.seat_assignments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  seating_chart_id UUID NOT NULL REFERENCES public.seating_charts(id) ON DELETE CASCADE,
  seat_label TEXT NOT NULL, -- e.g., "A1", "B2"
  person_id UUID REFERENCES public.people(id) ON DELETE SET NULL,
  language TEXT DEFAULT 'english', -- 'english' or 'hebrew'
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(seating_chart_id, seat_label)
);

-- Enable RLS
ALTER TABLE public.seating_charts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seat_assignments ENABLE ROW LEVEL SECURITY;

-- RLS policies for seating_charts
CREATE POLICY "Users can view seating charts in their shul"
  ON public.seating_charts FOR SELECT
  USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));

CREATE POLICY "Admins can manage seating charts in their shul"
  ON public.seating_charts FOR ALL
  USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()) AND 
         (has_role(auth.uid(), 'shul_admin'::app_role) OR has_role(auth.uid(), 'gabbai'::app_role)));

-- RLS policies for seat_assignments
CREATE POLICY "Users can view seat assignments in their shul"
  ON public.seat_assignments FOR SELECT
  USING (seating_chart_id IN (SELECT id FROM public.seating_charts WHERE shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid())));

CREATE POLICY "Admins can manage seat assignments in their shul"
  ON public.seat_assignments FOR ALL
  USING (seating_chart_id IN (SELECT id FROM public.seating_charts WHERE shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()) AND 
         (has_role(auth.uid(), 'shul_admin'::app_role) OR has_role(auth.uid(), 'gabbai'::app_role))));

-- Add triggers for updated_at
CREATE TRIGGER update_seating_charts_updated_at
  BEFORE UPDATE ON public.seating_charts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_seat_assignments_updated_at
  BEFORE UPDATE ON public.seat_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();