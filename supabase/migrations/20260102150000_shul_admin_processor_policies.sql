-- Allow Shul Admins to manage processor accounts for their shul

-- View
DROP POLICY IF EXISTS "Shul admins can view processor_accounts" ON public.processor_accounts;
CREATE POLICY "Shul admins can view processor_accounts"
ON public.processor_accounts
FOR SELECT
TO authenticated
USING (
    shul_id IN (
        SELECT shul_id FROM public.users 
        WHERE id = auth.uid() 
        AND has_role(auth.uid(), 'shul_admin'::app_role)
    )
);

-- Manage (Insert, Update, Delete)
DROP POLICY IF EXISTS "Shul admins can manage processor_accounts" ON public.processor_accounts;
CREATE POLICY "Shul admins can manage processor_accounts"
ON public.processor_accounts
FOR ALL
TO authenticated
USING (
    shul_id IN (
        SELECT shul_id FROM public.users 
        WHERE id = auth.uid() 
        AND has_role(auth.uid(), 'shul_admin'::app_role)
    )
)
WITH CHECK (
    shul_id IN (
        SELECT shul_id FROM public.users 
        WHERE id = auth.uid() 
        AND has_role(auth.uid(), 'shul_admin'::app_role)
    )
);
