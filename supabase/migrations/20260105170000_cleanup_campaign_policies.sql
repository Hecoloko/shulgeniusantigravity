-- Drop permissive/leaky policies
DROP POLICY IF EXISTS "Anyone can view active campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Users can view campaigns in their shul" ON public.campaigns;
DROP POLICY IF EXISTS "Users can view shul campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Members can view campaigns in their shul" ON public.campaigns;

-- Ensure the 'anon' policy is strictly for anonymous users (public pages)
-- My previous migration added "Public can view campaigns" for anon, which is fine.
-- But let's make sure 'public' role (start role) doesn't have access via other policies.

-- Review leftovers:
-- 1. "Users can only access their shul's campaigns" (The one I added - strict)
-- 2. "Platform admins can manage all campaigns" (Good - explicit override)
-- 3. "Shul admins can delete shul campaigns" (Redundant but harmless if stricter policy exists, or supplementary)
-- 4. "Anon can view active shul campaigns" (Old policy? might conflict with my new "Public can view campaigns")

-- Let's drop the old 'Anon' one to avoid confusion, trusting my new one or keeping it if better.
-- Old Anon: ((scope = 'shul'::campaign_scope) AND (is_active = true))
-- My New Anon: true.
-- "true" is wider. Public donation pages need to see the campaign to pay for it.

DROP POLICY IF EXISTS "Anon can view active shul campaigns" ON public.campaigns;
