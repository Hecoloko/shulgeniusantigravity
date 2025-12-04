-- Create payment_methods table for securely storing Sola vaulted card references
CREATE TABLE public.payment_methods (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  processor_account_id UUID NOT NULL REFERENCES public.processor_accounts(id) ON DELETE CASCADE,
  sola_customer_id TEXT,
  sola_payment_method_id TEXT,
  last4 TEXT,
  brand TEXT,
  exp_month INTEGER,
  exp_year INTEGER,
  cardholder_name TEXT,
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view payment methods in their shul"
ON public.payment_methods
FOR SELECT
USING (EXISTS (
  SELECT 1 FROM people p
  WHERE p.id = payment_methods.person_id
  AND user_in_shul(auth.uid(), p.shul_id)
));

CREATE POLICY "Admins can manage payment methods"
ON public.payment_methods
FOR ALL
USING (EXISTS (
  SELECT 1 FROM people p
  WHERE p.id = payment_methods.person_id
  AND user_in_shul(auth.uid(), p.shul_id)
  AND (has_role(auth.uid(), 'shul_admin') OR has_role(auth.uid(), 'accountant'))
));

-- Create index for faster lookups
CREATE INDEX idx_payment_methods_person ON public.payment_methods(person_id);
CREATE INDEX idx_payment_methods_processor ON public.payment_methods(processor_account_id);

-- Add trigger for updated_at
CREATE TRIGGER update_payment_methods_updated_at
BEFORE UPDATE ON public.payment_methods
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add payment_method_id to subscriptions for linking
ALTER TABLE public.subscriptions ADD COLUMN payment_method_id UUID REFERENCES public.payment_methods(id);