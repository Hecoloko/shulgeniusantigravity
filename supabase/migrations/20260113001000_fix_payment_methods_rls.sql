-- Allow members to view their own payment methods

DROP POLICY IF EXISTS "Members can view own payment methods" ON public.payment_methods;
CREATE POLICY "Members can view own payment methods"
ON public.payment_methods
FOR SELECT
TO authenticated
USING (
    person_id = (SELECT person_id FROM users WHERE id = auth.uid())
);
