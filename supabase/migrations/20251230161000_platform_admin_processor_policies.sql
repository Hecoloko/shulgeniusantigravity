-- Campaign Processors
CREATE POLICY "Platform admins can manage all campaign_processors"
ON "public"."campaign_processors" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Processor Accounts
CREATE POLICY "Platform admins can manage all processor_accounts"
ON "public"."processor_accounts" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );

-- Payment Processors
CREATE POLICY "Platform admins can manage all payment_processors"
ON "public"."payment_processors" FOR ALL TO authenticated
USING ( public.has_role(auth.uid(), 'platform_admin') );
