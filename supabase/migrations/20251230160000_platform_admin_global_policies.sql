-- Campaigns
DROP POLICY IF EXISTS "Platform admins can manage all campaigns" ON public."campaigns";
CREATE POLICY "Platform admins can manage all campaigns"
ON "public"."campaigns" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Items
DROP POLICY IF EXISTS "Platform admins can manage all items" ON public."items";
CREATE POLICY "Platform admins can manage all items"
ON "public"."items" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- People
DROP POLICY IF EXISTS "Platform admins can manage all people" ON public."people";
CREATE POLICY "Platform admins can manage all people"
ON "public"."people" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Invoices
DROP POLICY IF EXISTS "Platform admins can manage all invoices" ON public."invoices";
CREATE POLICY "Platform admins can manage all invoices"
ON "public"."invoices" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Payments
DROP POLICY IF EXISTS "Platform admins can manage all payments" ON public."payments";
CREATE POLICY "Platform admins can manage all payments"
ON "public"."payments" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Kibbudim
DROP POLICY IF EXISTS "Platform admins can manage all kibbudim" ON public."kibbudim";
CREATE POLICY "Platform admins can manage all kibbudim"
ON "public"."kibbudim" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Kibbud Types
DROP POLICY IF EXISTS "Platform admins can manage all kibbud_types" ON public."kibbud_types";
CREATE POLICY "Platform admins can manage all kibbud_types"
ON "public"."kibbud_types" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Forms
DROP POLICY IF EXISTS "Platform admins can manage all forms" ON public."forms";
CREATE POLICY "Platform admins can manage all forms"
ON "public"."forms" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Form Fields
DROP POLICY IF EXISTS "Platform admins can manage all form_fields" ON public."form_fields";
CREATE POLICY "Platform admins can manage all form_fields"
ON "public"."form_fields" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );
