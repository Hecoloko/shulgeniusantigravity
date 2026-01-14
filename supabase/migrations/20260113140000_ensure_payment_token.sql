-- Ensure payment_token exists on invoices
-- This fixes the 500 error in send-invoice-email which requires this token

DO $$
BEGIN
    -- Check if column exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='invoices' AND column_name='payment_token') THEN
        ALTER TABLE public.invoices ADD COLUMN payment_token uuid DEFAULT gen_random_uuid();
    END IF;
END $$;

-- Ensure index exists
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_payment_token ON public.invoices(payment_token);

-- Backfill any missing tokens (for invoices created before this migration or if default failed)
UPDATE public.invoices 
SET payment_token = gen_random_uuid() 
WHERE payment_token IS NULL;
