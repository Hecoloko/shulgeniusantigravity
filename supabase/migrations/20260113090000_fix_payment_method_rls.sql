-- Enable Update/Delete for relevant roles
BEGIN;

-- Allow admins to update sola_payment_methods (needed for soft delete)
DROP POLICY IF EXISTS "Admins update shul methods" ON public.sola_payment_methods;
CREATE POLICY "Admins update shul methods" ON public.sola_payment_methods
    FOR UPDATE
    USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));

-- Allow members to update own methods
DROP POLICY IF EXISTS "Members update own methods" ON public.sola_payment_methods;
CREATE POLICY "Members update own methods" ON public.sola_payment_methods
    FOR UPDATE
    USING (person_id IN (SELECT person_id FROM public.users WHERE id = auth.uid()));

-- Also check payment_methods public table if it exists and has RLS
-- Assuming payment_methods mirrors permissions
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'payment_methods') THEN
        ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
        
        DROP POLICY IF EXISTS "Admins update payment methods" ON public.payment_methods;
        CREATE POLICY "Admins update payment methods" ON public.payment_methods
            FOR UPDATE USING (person_id IN (SELECT person_id FROM public.people WHERE shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid())));
        
        DROP POLICY IF EXISTS "Members update payment methods" ON public.payment_methods;
        CREATE POLICY "Members update payment methods" ON public.payment_methods
            FOR UPDATE USING (person_id IN (SELECT person_id FROM public.users WHERE id = auth.uid()));

         DROP POLICY IF EXISTS "Admins delete payment methods" ON public.payment_methods;
        CREATE POLICY "Admins delete payment methods" ON public.payment_methods
            FOR DELETE USING (person_id IN (SELECT person_id FROM public.people WHERE shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid())));
            
         DROP POLICY IF EXISTS "Members delete payment methods" ON public.payment_methods;
        CREATE POLICY "Members delete payment methods" ON public.payment_methods
            FOR DELETE USING (person_id IN (SELECT person_id FROM public.users WHERE id = auth.uid()));
    END IF;
END
$$;

COMMIT;
