-- Add anon role policies for public payment pages

-- Allow anonymous users to view shuls (for payment pages)
DROP POLICY IF EXISTS "Anon can view shuls by slug" ON public.shuls;
CREATE POLICY "Anon can view shuls by slug" 
ON public.shuls
FOR SELECT
TO anon
USING (true);

-- Allow anonymous users to view active processor accounts (for payment pages)
DROP POLICY IF EXISTS "Anon can view active processor accounts" ON public.processor_accounts;
CREATE POLICY "Anon can view active processor accounts" 
ON public.processor_accounts
FOR SELECT
TO anon
USING (is_active = true);