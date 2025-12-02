-- Allow admins and accountants to manage invoice_items (insert/update/delete)
CREATE POLICY "Admins and accountants can manage invoice items"
ON public.invoice_items
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.invoices
    WHERE invoices.id = invoice_items.invoice_id
      AND user_in_shul(auth.uid(), invoices.shul_id)
      AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant'))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.invoices
    WHERE invoices.id = invoice_items.invoice_id
      AND user_in_shul(auth.uid(), invoices.shul_id)
      AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant'))
  )
);