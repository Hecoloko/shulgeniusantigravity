-- Enable RLS on campaigns table
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

-- 1. Policy for Authenticated Users (Admins, Members)
-- They can only see/edit campaigns belonging to their shul
CREATE POLICY "Users can only access their shul's campaigns"
ON public.campaigns
FOR ALL
TO authenticated
USING (
  shul_id = (SELECT get_user_shul_id(auth.uid()))
)
WITH CHECK (
  shul_id = (SELECT get_user_shul_id(auth.uid()))
);

-- 2. Policy for Anonymous Users (Public Donation Pages)
-- They can view all campaigns (filtering happens via query params normally)
-- We allow this to ensure public pages don't break, but we prevents logged-in auth leakage.
CREATE POLICY "Public can view campaigns"
ON public.campaigns
FOR SELECT
TO anon
USING (true);
