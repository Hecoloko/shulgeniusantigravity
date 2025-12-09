-- Add billing_type column to subscriptions table to track how the subscription is paid
ALTER TABLE public.subscriptions 
ADD COLUMN IF NOT EXISTS billing_type text DEFAULT 'invoiced' 
CHECK (billing_type IN ('recurring_cc', 'invoiced'));