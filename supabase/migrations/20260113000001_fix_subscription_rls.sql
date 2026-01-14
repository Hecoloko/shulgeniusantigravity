-- Give Platform Admin access to Subscriptions and Subscription Templates

-- Subscriptions
DROP POLICY IF EXISTS "Admins can manage subscriptions" ON public.subscriptions;
CREATE POLICY "Admins can manage subscriptions"
ON public.subscriptions
FOR ALL
TO authenticated
USING (
    (user_in_shul(auth.uid(), shul_id) AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant')))
    OR
    has_role(auth.uid(), 'platform_admin')
)
WITH CHECK (
    (user_in_shul(auth.uid(), shul_id) AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant')))
    OR
    has_role(auth.uid(), 'platform_admin')
);

-- Subscription Templates
DROP POLICY IF EXISTS "Admins can manage subscription templates" ON public.subscription_templates;
CREATE POLICY "Admins can manage subscription templates"
ON public.subscription_templates
FOR ALL
TO authenticated
USING (
    (user_in_shul(auth.uid(), shul_id) AND has_role(auth.uid(), 'shul_admin'))
    OR
    has_role(auth.uid(), 'platform_admin')
)
WITH CHECK (
    (user_in_shul(auth.uid(), shul_id) AND has_role(auth.uid(), 'shul_admin'))
    OR
    has_role(auth.uid(), 'platform_admin')
);
