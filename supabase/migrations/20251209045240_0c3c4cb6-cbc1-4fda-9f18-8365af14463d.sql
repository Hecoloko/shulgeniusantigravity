-- Allow shul admins to update their own shul
DROP POLICY IF EXISTS "Shul admins can update their shul" ON public.shuls;
CREATE POLICY "Shul admins can update their shul" 
ON public.shuls
FOR UPDATE
TO authenticated
USING (user_in_shul(auth.uid(), id) AND has_role(auth.uid(), 'shul_admin'))
WITH CHECK (user_in_shul(auth.uid(), id) AND has_role(auth.uid(), 'shul_admin'));

-- Fix anon access to processor_accounts - allow viewing by shul for public payment pages
DROP POLICY IF EXISTS "Anon can view active processor accounts" ON public.processor_accounts;
CREATE POLICY "Anon can view active processor accounts" 
ON public.processor_accounts
FOR SELECT
TO anon
USING (is_active = true);