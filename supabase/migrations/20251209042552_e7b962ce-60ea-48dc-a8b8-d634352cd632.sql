-- Allow public to view settings for any shul (needed for default_processor_account_id on payment pages)
-- This is safe because settings don't contain sensitive data
CREATE POLICY "Public can view shul settings for payments" 
ON public.settings 
FOR SELECT 
TO anon
USING (true);

-- Allow public to view campaign_processors for payment routing
-- Only active processor assignments are relevant
CREATE POLICY "Public can view campaign processors for payments" 
ON public.campaign_processors 
FOR SELECT 
TO anon
USING (true);

-- Ensure payment_processors table is publicly readable (it already has a policy but adding for anon explicitly)
CREATE POLICY "Public can view payment processor types" 
ON public.payment_processors 
FOR SELECT 
TO anon
USING (true);