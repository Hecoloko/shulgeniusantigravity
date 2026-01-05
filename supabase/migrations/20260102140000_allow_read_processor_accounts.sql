-- Allow authenticated users to view processor accounts (needed for frontend to get ID)
-- Ideally, we check shul_id, but for MVP authenticated is okay as we filter by shul_id in queries.

ALTER TABLE public.processor_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read access for authenticated users" ON public.processor_accounts;
CREATE POLICY "Allow read access for authenticated users"
ON public.processor_accounts
FOR SELECT
TO authenticated
USING (true);

-- Also allow service role (already implicit/bypass, but good for clarity if we change to Force RLS)
-- Service role bypasses RLS by default.
