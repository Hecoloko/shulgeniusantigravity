-- Allow admins and accountants to manage payment_applications
CREATE POLICY "Admins and accountants can manage payment applications"
ON public.payment_applications
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.payments
    WHERE payments.id = payment_applications.payment_id
      AND user_in_shul(auth.uid(), payments.shul_id)
      AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant'))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.payments
    WHERE payments.id = payment_applications.payment_id
      AND user_in_shul(auth.uid(), payments.shul_id)
      AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant'))
  )
);