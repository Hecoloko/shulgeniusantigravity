-- Create activity_logs table for tracking emails and system events
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('email', 'sms', 'system', 'payment', 'invoice')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('sent', 'pending', 'failed', 'delivered', 'bounced')),
  to_name TEXT,
  to_email TEXT,
  to_phone TEXT,
  subject TEXT,
  message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  entity_type TEXT, -- e.g., 'invoice', 'payment', 'member'
  entity_id UUID,
  person_id UUID REFERENCES public.people(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
DROP POLICY IF EXISTS "Users can view activity logs in their shul" ON public.activity_logs;
CREATE POLICY "Users can view activity logs in their shul"
ON public.activity_logs
FOR SELECT
USING (user_in_shul(auth.uid(), shul_id));

DROP POLICY IF EXISTS "Admins can insert activity logs" ON public.activity_logs;
CREATE POLICY "Admins can insert activity logs"
ON public.activity_logs
FOR INSERT
WITH CHECK (user_in_shul(auth.uid(), shul_id));

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_activity_logs_shul_id ON public.activity_logs(shul_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_type ON public.activity_logs(type);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs(created_at DESC);