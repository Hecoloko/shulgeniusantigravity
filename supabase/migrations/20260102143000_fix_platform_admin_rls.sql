-- Give Platform Admin access to Invoices and Items
-- Since policies are defined using complex logic, let's add specific policies for platform_admin to bypass shul checks if needed, 
-- or just ensure they are included.

-- Invoice Items
DROP POLICY IF EXISTS "Admins and accountants can manage invoice items" ON public.invoice_items;
CREATE POLICY "Admins and accountants can manage invoice items"
ON public.invoice_items
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM invoices i
    WHERE i.id = invoice_items.invoice_id
    AND (
      -- Access if user is in shul + role
      (user_in_shul(auth.uid(), i.shul_id) AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant')))
      OR
      -- Access if Platform Admin
      has_role(auth.uid(), 'platform_admin')
    )
  )
);

-- Invoices
DROP POLICY IF EXISTS "Admins and accountants can manage invoices" ON public.invoices;
CREATE POLICY "Admins and accountants can manage invoices"
ON public.invoices
FOR ALL
TO authenticated
USING (
    (user_in_shul(auth.uid(), shul_id) AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant')))
    OR
    has_role(auth.uid(), 'platform_admin')
);
