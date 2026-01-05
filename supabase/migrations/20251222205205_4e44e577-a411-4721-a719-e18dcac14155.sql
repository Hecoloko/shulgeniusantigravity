DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'campaign_scope') THEN
    CREATE TYPE public.campaign_scope AS ENUM ('shul', 'global');
  END IF;
END$$;

-- Scope model
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS scope public.campaign_scope NOT NULL DEFAULT 'shul';

-- Allow GLOBAL campaigns (shul_id NULL)
ALTER TABLE public.campaigns
  ALTER COLUMN shul_id DROP NOT NULL;

ALTER TABLE public.campaigns
  DROP CONSTRAINT IF EXISTS campaigns_scope_shul_id_check;

ALTER TABLE public.campaigns
  ADD CONSTRAINT campaigns_scope_shul_id_check
  CHECK (
    (scope = 'shul' AND shul_id IS NOT NULL)
    OR
    (scope = 'global' AND shul_id IS NULL)
  );

-- Role helpers (shul-scoped)
CREATE OR REPLACE FUNCTION public.has_role_in_shul(_user_id uuid, _shul_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND shul_id = _shul_id
      AND role = _role
  );
$$;

-- IMPORTANT: membership check must NOT depend on mutable users.shul_id
CREATE OR REPLACE FUNCTION public.user_in_shul(_user_id uuid, _shul_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND shul_id = _shul_id
  );
$$;

-- ===== campaigns RLS (remove cross-shul leakage) =====

-- Public pages can read ACTIVE SHUL campaigns only (does NOT apply to authenticated)
DROP POLICY IF EXISTS "Anon can view active shul campaigns" ON public.campaigns;
CREATE POLICY "Anon can view active shul campaigns"
ON public.campaigns
FOR SELECT
TO anon
USING (scope = 'shul' AND is_active = true);

-- Authenticated shul-scoped reads
DROP POLICY IF EXISTS "Users can view shul campaigns" ON public.campaigns;
CREATE POLICY "Users can view shul campaigns"
ON public.campaigns
FOR SELECT
TO authenticated
USING (scope = 'shul' AND user_in_shul(auth.uid(), shul_id));

-- GLOBAL reads (master admin only)
DROP POLICY IF EXISTS "Super admins can view global campaigns" ON public.campaigns;
CREATE POLICY "Super admins can view global campaigns"
ON public.campaigns
FOR SELECT
TO authenticated
USING (scope = 'global' AND has_role(auth.uid(), 'super_admin'));

-- SHUL writes (shul admin of that shul OR master admin)
DROP POLICY IF EXISTS "Shul admins can insert shul campaigns" ON public.campaigns;
CREATE POLICY "Shul admins can insert shul campaigns"
ON public.campaigns
FOR INSERT
TO authenticated
WITH CHECK (
  scope = 'shul'
  AND shul_id IS NOT NULL
  AND (
    has_role_in_shul(auth.uid(), shul_id, 'shul_admin')
    OR has_role(auth.uid(), 'super_admin')
  )
);

DROP POLICY IF EXISTS "Shul admins can update shul campaigns" ON public.campaigns;
CREATE POLICY "Shul admins can update shul campaigns"
ON public.campaigns
FOR UPDATE
TO authenticated
USING (
  scope = 'shul'
  AND shul_id IS NOT NULL
  AND (
    has_role_in_shul(auth.uid(), shul_id, 'shul_admin')
    OR has_role(auth.uid(), 'super_admin')
  )
)
WITH CHECK (
  scope = 'shul'
  AND shul_id IS NOT NULL
  AND (
    has_role_in_shul(auth.uid(), shul_id, 'shul_admin')
    OR has_role(auth.uid(), 'super_admin')
  )
);

DROP POLICY IF EXISTS "Shul admins can delete shul campaigns" ON public.campaigns;
CREATE POLICY "Shul admins can delete shul campaigns"
ON public.campaigns
FOR DELETE
TO authenticated
USING (
  scope = 'shul'
  AND shul_id IS NOT NULL
  AND (
    has_role_in_shul(auth.uid(), shul_id, 'shul_admin')
    OR has_role(auth.uid(), 'super_admin')
  )
);

-- GLOBAL writes (master admin only)
DROP POLICY IF EXISTS "Super admins can manage global campaigns" ON public.campaigns;
CREATE POLICY "Super admins can manage global campaigns"
ON public.campaigns
FOR ALL
TO authenticated
USING (scope = 'global' AND shul_id IS NULL AND has_role(auth.uid(), 'super_admin'))
WITH CHECK (scope = 'global' AND shul_id IS NULL AND has_role(auth.uid(), 'super_admin'));

-- ===== campaign_processors RLS hardening =====

DROP POLICY IF EXISTS "Anon can view campaign processors for payments" ON public.campaign_processors;
CREATE POLICY "Anon can view campaign processors for payments"
ON public.campaign_processors
FOR SELECT
TO anon
USING (true);

DROP POLICY IF EXISTS "Users can view campaign processors" ON public.campaign_processors;
CREATE POLICY "Users can view campaign processors"
ON public.campaign_processors
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'shul'
      AND user_in_shul(auth.uid(), c.shul_id)
  )
  OR
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'global'
      AND has_role(auth.uid(), 'super_admin')
  )
);

DROP POLICY IF EXISTS "Admins can insert campaign processors" ON public.campaign_processors;
CREATE POLICY "Admins can insert campaign processors"
ON public.campaign_processors
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'shul'
      AND (
        has_role_in_shul(auth.uid(), c.shul_id, 'shul_admin')
        OR has_role(auth.uid(), 'super_admin')
      )
  )
  OR
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'global'
      AND has_role(auth.uid(), 'super_admin')
  )
);

DROP POLICY IF EXISTS "Admins can update campaign processors" ON public.campaign_processors;
CREATE POLICY "Admins can update campaign processors"
ON public.campaign_processors
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'shul'
      AND (
        has_role_in_shul(auth.uid(), c.shul_id, 'shul_admin')
        OR has_role(auth.uid(), 'super_admin')
      )
  )
  OR
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'global'
      AND has_role(auth.uid(), 'super_admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'shul'
      AND (
        has_role_in_shul(auth.uid(), c.shul_id, 'shul_admin')
        OR has_role(auth.uid(), 'super_admin')
      )
  )
  OR
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'global'
      AND has_role(auth.uid(), 'super_admin')
  )
);

DROP POLICY IF EXISTS "Admins can delete campaign processors" ON public.campaign_processors;
CREATE POLICY "Admins can delete campaign processors"
ON public.campaign_processors
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'shul'
      AND (
        has_role_in_shul(auth.uid(), c.shul_id, 'shul_admin')
        OR has_role(auth.uid(), 'super_admin')
      )
  )
  OR
  EXISTS (
    SELECT 1
    FROM public.campaigns c
    WHERE c.id = campaign_processors.campaign_id
      AND c.scope = 'global'
      AND has_role(auth.uid(), 'super_admin')
  )
);

-- ===== processor_accounts: prevent authenticated cross-shul reads via anon policies =====

DROP POLICY IF EXISTS "Anon can view active processor accounts" ON public.processor_accounts;
CREATE POLICY "Anon can view active processor accounts"
ON public.processor_accounts
FOR SELECT
TO anon
USING (is_active = true);

DROP POLICY IF EXISTS "Anon can view active processor accounts for payments" ON public.processor_accounts;
CREATE POLICY "Anon can view active processor accounts for payments"
ON public.processor_accounts
FOR SELECT
TO anon
USING (is_active = true);
