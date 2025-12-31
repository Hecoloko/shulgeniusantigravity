-- Add Stripe columns to items table
ALTER TABLE public.items 
ADD COLUMN IF NOT EXISTS stripe_product_id text,
ADD COLUMN IF NOT EXISTS stripe_price_id text;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_items_stripe_product_id ON public.items(stripe_product_id);
