-- Fix critical security issue: Remove overly permissive public access to people table
-- This exposes PII including emails, phone numbers, addresses, dates of birth, and financial data

DROP POLICY IF EXISTS "Public can view people basic info" ON public.people;

-- Create a more restrictive policy that only allows viewing people when tied to an invoice the user is accessing
-- This is needed for public payment pages to verify invoice recipient
CREATE POLICY "Public can view person for invoice verification" 
ON public.people 
FOR SELECT 
TO anon
USING (
  -- Only allow viewing a person if they are linked to an invoice being accessed
  -- This should be handled through edge functions instead for better security
  false
);

-- Note: Public payment pages will use edge functions that call with service role key
-- to safely retrieve minimal person info (first name, last name) for invoice display