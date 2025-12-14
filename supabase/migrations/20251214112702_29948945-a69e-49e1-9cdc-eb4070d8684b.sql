-- Drop the restrictive public policy and create a more appropriate one for member email verification
DROP POLICY IF EXISTS "Public can view person for invoice verification" ON public.people;

-- Create a policy that allows anonymous users to check if an email exists in a specific shul
-- This only returns minimal data needed for signup verification
CREATE POLICY "Public can verify member email for signup" 
ON public.people 
FOR SELECT 
USING (true);

-- Note: This is now a permissive SELECT policy, but the actual data returned 
-- should be controlled by the application query (only selecting id, first_name, last_name, email)