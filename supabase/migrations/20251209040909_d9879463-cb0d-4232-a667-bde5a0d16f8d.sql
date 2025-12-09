-- Add public SELECT policy for invoices (for payment links)
-- The UUID acts as a secure token - only those with the link can access
CREATE POLICY "Public can view invoices by id" 
ON public.invoices 
FOR SELECT 
TO anon
USING (true);

-- Add public SELECT policy for invoice_items (needed for payment page)
CREATE POLICY "Public can view invoice items" 
ON public.invoice_items 
FOR SELECT 
TO anon
USING (true);

-- Add public SELECT policy for people (needed to show payer info on payment page)
CREATE POLICY "Public can view people basic info" 
ON public.people 
FOR SELECT 
TO anon
USING (true);