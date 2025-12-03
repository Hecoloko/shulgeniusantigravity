-- Create minyan_schedules table for davening times
CREATE TABLE public.minyan_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shul_id uuid NOT NULL REFERENCES shuls(id) ON DELETE CASCADE,
  day_type text NOT NULL, -- 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'shabbos', 'yom_tov', 'rosh_chodesh'
  service_type text NOT NULL, -- 'shacharis', 'mincha', 'maariv', 'shiur'
  time text NOT NULL,
  is_zman boolean DEFAULT false,
  notes text,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.minyan_schedules ENABLE ROW LEVEL SECURITY;

-- Public read access (no auth required for viewing schedules)
CREATE POLICY "Anyone can view active minyan schedules"
ON public.minyan_schedules
FOR SELECT
USING (is_active = true);

-- Admins can manage schedules
CREATE POLICY "Admins can manage minyan schedules"
ON public.minyan_schedules
FOR ALL
USING (user_in_shul(auth.uid(), shul_id) AND has_role(auth.uid(), 'shul_admin'::app_role))
WITH CHECK (user_in_shul(auth.uid(), shul_id) AND has_role(auth.uid(), 'shul_admin'::app_role));

-- Add trigger for updated_at
CREATE TRIGGER update_minyan_schedules_updated_at
BEFORE UPDATE ON public.minyan_schedules
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add public read policy for shuls (for public pages)
CREATE POLICY "Anyone can view shuls by slug"
ON public.shuls
FOR SELECT
USING (true);

-- Add public read policy for campaigns (for donation page)
CREATE POLICY "Anyone can view active campaigns"
ON public.campaigns
FOR SELECT
USING (is_active = true);

-- Add public read policy for processor_accounts (for payment processing)
CREATE POLICY "Anyone can view active processor accounts for payments"
ON public.processor_accounts
FOR SELECT
USING (is_active = true);