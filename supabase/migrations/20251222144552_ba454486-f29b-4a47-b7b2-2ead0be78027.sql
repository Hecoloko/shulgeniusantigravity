-- Add RLS policies for members to view their own data

-- Members can view their own invoices (via linked person_id)
DROP POLICY IF EXISTS "Members can view their own invoices" ON public.invoices;
CREATE POLICY "Members can view their own invoices" 
ON public.invoices 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() 
    AND u.person_id = invoices.person_id
    AND has_role(auth.uid(), 'member'::app_role)
  )
);

-- Members can view their own invoice items
DROP POLICY IF EXISTS "Members can view their own invoice items" ON public.invoice_items;
CREATE POLICY "Members can view their own invoice items" 
ON public.invoice_items 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.invoices i
    JOIN public.users u ON u.person_id = i.person_id
    WHERE i.id = invoice_items.invoice_id
    AND u.id = auth.uid()
    AND has_role(auth.uid(), 'member'::app_role)
  )
);

-- Members can view their own payments
DROP POLICY IF EXISTS "Members can view their own payments" ON public.payments;
CREATE POLICY "Members can view their own payments" 
ON public.payments 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() 
    AND u.person_id = payments.person_id
    AND has_role(auth.uid(), 'member'::app_role)
  )
);

-- Members can view their own subscriptions
DROP POLICY IF EXISTS "Members can view their own subscriptions" ON public.subscriptions;
CREATE POLICY "Members can view their own subscriptions" 
ON public.subscriptions 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() 
    AND u.person_id = subscriptions.person_id
    AND has_role(auth.uid(), 'member'::app_role)
  )
);

-- Members can view their own payment methods
DROP POLICY IF EXISTS "Members can view their own payment methods" ON public.payment_methods;
CREATE POLICY "Members can view their own payment methods" 
ON public.payment_methods 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() 
    AND u.person_id = payment_methods.person_id
    AND has_role(auth.uid(), 'member'::app_role)
  )
);

-- Members can view their own person record
DROP POLICY IF EXISTS "Members can view their own person record" ON public.people;
CREATE POLICY "Members can view their own person record" 
ON public.people 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() 
    AND u.person_id = people.id
    AND has_role(auth.uid(), 'member'::app_role)
  )
);

-- Members can view their shul info (for portal header)
DROP POLICY IF EXISTS "Members can view their shul" ON public.shuls;
CREATE POLICY "Members can view their shul" 
ON public.shuls 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() 
    AND u.shul_id = shuls.id
    AND has_role(auth.uid(), 'member'::app_role)
  )
);

-- Members can view campaigns (for subscription details)
DROP POLICY IF EXISTS "Members can view campaigns in their shul" ON public.campaigns;
CREATE POLICY "Members can view campaigns in their shul" 
ON public.campaigns 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() 
    AND u.shul_id = campaigns.shul_id
    AND has_role(auth.uid(), 'member'::app_role)
  )
);