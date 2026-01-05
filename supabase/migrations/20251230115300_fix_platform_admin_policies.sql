-- Fix Platform Admin Policies on user_roles to avoid recursion

-- 1. Ensure platform_admin value exists (just in case)
ALTER TYPE "public"."app_role" ADD VALUE IF NOT EXISTS 'platform_admin';

-- 2. Drop potentially broken policies if they exist
DROP POLICY IF EXISTS "Platform admins can view all user_roles" ON "public"."user_roles";
DROP POLICY IF EXISTS "Platform admins can manage all user_roles" ON "public"."user_roles";
DROP POLICY IF EXISTS "Platform admins can view all shuls" ON "public"."shuls";
DROP POLICY IF EXISTS "Platform admins can view all users" ON "public"."users";

-- 3. Re-create policies using has_role() (which is SECURITY DEFINER)

-- shuls
DROP POLICY IF EXISTS "Platform admins can view all shuls" ON public."shuls";
CREATE POLICY "Platform admins can view all shuls"
ON "public"."shuls" FOR SELECT TO authenticated
USING ( 
  public.has_role(auth.uid(), 'platform_admin')
);

-- users
DROP POLICY IF EXISTS "Platform admins can view all users" ON public."users";
CREATE POLICY "Platform admins can view all users"
ON "public"."users" FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'platform_admin')
);

-- user_roles (The critical one)
-- View: Access to ALL roles
DROP POLICY IF EXISTS "Platform admins can view all user_roles" ON public."user_roles";
CREATE POLICY "Platform admins can view all user_roles"
ON "public"."user_roles" FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'platform_admin') 
);

-- Manage: Insert/Update/Delete roles
DROP POLICY IF EXISTS "Platform admins can manage all user_roles" ON public."user_roles";
CREATE POLICY "Platform admins can manage all user_roles"
ON "public"."user_roles" FOR ALL TO authenticated
USING (
  public.has_role(auth.uid(), 'platform_admin')
);
