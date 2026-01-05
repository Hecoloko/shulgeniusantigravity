-- Add campaign_id column to invoices table
ALTER TABLE public.invoices 
ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES public.campaigns(id);

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_invoices_campaign_id ON public.invoices(campaign_id);

-- Update RLS policies if needed (usually implicit for references, but ensuring access)
-- (Assuming standard CRUD policies exist)
