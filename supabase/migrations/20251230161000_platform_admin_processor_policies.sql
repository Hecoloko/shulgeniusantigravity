-- Campaign Processors
DROP POLICY IF EXISTS "Platform admins can manage all campaign_processors" ON public."campaign_processors";
CREATE POLICY "Platform admins can manage all campaign_processors"
ON "public"."campaign_processors" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Processor Accounts
DROP POLICY IF EXISTS "Platform admins can manage all processor_accounts" ON public."processor_accounts";
CREATE POLICY "Platform admins can manage all processor_accounts"
ON "public"."processor_accounts" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Payment Processors
DROP POLICY IF EXISTS "Platform admins can manage all payment_processors" ON public."payment_processors";
CREATE POLICY "Platform admins can manage all payment_processors"
ON "public"."payment_processors" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );
