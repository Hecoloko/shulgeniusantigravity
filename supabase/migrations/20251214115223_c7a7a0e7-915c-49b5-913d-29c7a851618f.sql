-- Remove the insecure public policy on people table
DROP POLICY IF EXISTS "Public can verify member email for signup" ON public.people;