-- Expand activity_logs checks to support donations and payments
DO $$ 
BEGIN
    -- Drop existing constraints if they exist
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'activity_logs_type_check') THEN
        ALTER TABLE public.activity_logs DROP CONSTRAINT activity_logs_type_check;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'activity_logs_status_check') THEN
        ALTER TABLE public.activity_logs DROP CONSTRAINT activity_logs_status_check;
    END IF;
END $$;

-- Add updated constraints
ALTER TABLE public.activity_logs ADD CONSTRAINT activity_logs_type_check
 CHECK (type IN ('email', 'sms', 'system', 'payment', 'invoice', 'donation'));

ALTER TABLE public.activity_logs ADD CONSTRAINT activity_logs_status_check
 CHECK (status IN ('sent', 'pending', 'failed', 'delivered', 'bounced', 'completed', 'success', 'paid'));
