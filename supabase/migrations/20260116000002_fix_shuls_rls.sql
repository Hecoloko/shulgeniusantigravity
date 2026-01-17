-- Migration: Fix Shules RLS to support Multi-Tenancy
-- Purpose: Allow users to see ALL shuls they are members of, not just the one in users.shul_id

-- 1. Create new permissive policy based on user_roles
CREATE POLICY "Users can view shuls they belong to" ON public.shuls
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
    AND ur.shul_id = shuls.id
  )
);

-- 2. Note: We keep existing policies as OR conditions. RLS is permissive (if ANY policy matches, access is granted).
-- This ensures we don't break existing 'public' or 'admin' access logic, but purely ADD the ability to see via membership.
