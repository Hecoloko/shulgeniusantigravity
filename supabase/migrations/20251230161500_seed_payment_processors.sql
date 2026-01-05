-- Seed payment processors (using 'other' for types not in the strict enum)
-- We remove 'is_active' based on schema check.

-- Stripe
INSERT INTO public.payment_processors (name, processor_type)
SELECT 'Stripe', 'stripe' 
WHERE NOT EXISTS (SELECT 1 FROM public.payment_processors WHERE name = 'Stripe');

-- Cardknox
INSERT INTO public.payment_processors (name, processor_type)
SELECT 'Cardknox', 'cardknox' 
WHERE NOT EXISTS (SELECT 1 FROM public.payment_processors WHERE name = 'Cardknox');

-- Banquest (mapped to 'other')
INSERT INTO public.payment_processors (name, processor_type)
SELECT 'Banquest', 'other' 
WHERE NOT EXISTS (SELECT 1 FROM public.payment_processors WHERE name = 'Banquest');

-- USAePay (mapped to 'other')
INSERT INTO public.payment_processors (name, processor_type)
SELECT 'USAePay', 'other' 
WHERE NOT EXISTS (SELECT 1 FROM public.payment_processors WHERE name = 'USAePay');

-- PayPal
INSERT INTO public.payment_processors (name, processor_type)
SELECT 'PayPal', 'paypal' 
WHERE NOT EXISTS (SELECT 1 FROM public.payment_processors WHERE name = 'PayPal');

-- Authorize.Net (mapped to 'other')
INSERT INTO public.payment_processors (name, processor_type)
SELECT 'Authorize.Net', 'other' 
WHERE NOT EXISTS (SELECT 1 FROM public.payment_processors WHERE name = 'Authorize.Net');

-- Ensure RLS allows reading these types
DROP POLICY IF EXISTS "Everyone can view payment processor types" ON "public"."payment_processors";
DROP POLICY IF EXISTS "Everyone can view payment processor types" ON public."payment_processors";
CREATE POLICY "Everyone can view payment processor types"
ON "public"."payment_processors" FOR SELECT TO authenticated
USING (true);
