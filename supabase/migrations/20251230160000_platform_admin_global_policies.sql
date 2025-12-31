-- Campaigns
CREATE POLICY "Platform admins can manage all campaigns"
ON "public"."campaigns" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Items
CREATE POLICY "Platform admins can manage all items"
ON "public"."items" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- People
CREATE POLICY "Platform admins can manage all people"
ON "public"."people" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Invoices
CREATE POLICY "Platform admins can manage all invoices"
ON "public"."invoices" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Payments
CREATE POLICY "Platform admins can manage all payments"
ON "public"."payments" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Kibbudim
CREATE POLICY "Platform admins can manage all kibbudim"
ON "public"."kibbudim" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Kibbud Types
CREATE POLICY "Platform admins can manage all kibbud_types"
ON "public"."kibbud_types" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Forms
CREATE POLICY "Platform admins can manage all forms"
ON "public"."forms" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Form Fields
CREATE POLICY "Platform admins can manage all form_fields"
ON "public"."form_fields" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );
