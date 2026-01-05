-- Fix RLS policies for settings table to allow platform_admin and super_admin access
-- They are global roles (shul_id is NULL) so user_in_shul check fails for them

-- 1. "Users can view settings in their shul" (SELECT)
DROP POLICY IF EXISTS "Users can view settings in their shul" ON public.settings;
CREATE POLICY "Users can view settings in their shul" ON public.settings 
FOR SELECT 
USING (
  public.user_in_shul(auth.uid(), shul_id) 
  OR public.has_role(auth.uid(), 'platform_admin') 
  OR public.has_role(auth.uid(), 'super_admin')
);

-- 2. "Admins can manage settings" (ALL)
DROP POLICY IF EXISTS "Admins can manage settings" ON public.settings;
CREATE POLICY "Admins can manage settings" ON public.settings 
USING (
  (public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'))
  OR public.has_role(auth.uid(), 'platform_admin')
  OR public.has_role(auth.uid(), 'super_admin')
);
