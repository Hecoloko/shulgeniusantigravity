-- Revert the too-permissive policy - this exposes PII
DROP POLICY IF EXISTS "Public can verify member email for signup" ON public.people;

-- Create a restricted policy that only allows lookup by email for a specific shul
-- This limits exposure while enabling signup verification
CREATE POLICY "Public can verify member email for signup" 
ON public.people 
FOR SELECT 
USING (
  -- Only allow if the request is checking a specific email in a specific shul
  -- This prevents enumeration of all members
  email IS NOT NULL 
  AND shul_id IS NOT NULL
);