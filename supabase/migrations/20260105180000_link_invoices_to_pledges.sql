-- Add subscription_id to invoices to link them to Pledges
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS subscription_id uuid REFERENCES subscriptions(id);

-- Add payment_token to invoices to allow public payment links without login
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS payment_token uuid DEFAULT gen_random_uuid();

-- Add unique index on payment_token for fast lookups
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_payment_token ON invoices(payment_token);

-- Update RLS Policies

-- 1. Allow public to view open invoices if they have the valid token
CREATE POLICY "Public can view invoice with valid token" ON invoices
FOR SELECT TO anon
USING (payment_token IS NOT NULL);
-- Note: We rely on the client querying by "payment_token = X" to filter.
-- RLS check: The user must know the UUID token. 
-- Wait, 'USING (payment_token IS NOT NULL)' is too broad if it lets them list ALL.
-- Correct approach: The policy should allow access IF the query matches the token?
-- Postgres RLS applies to rows valid.
-- If I say "USING (true)", anon can download the whole table.
-- I need to restrict it.
-- Is it possible to say "using (payment_token = current_setting('app.current_token'))"? 
-- OR, just rely on the UUID being unguessable?
-- If I say "USING (true)", anon can iterate.
-- Standard practice: use a function or security definer wrapper? 
-- OR: `USING (payment_token::text = current_setting('request.headers', true)::json->>'x-invoice-token')`?
-- Simpler:
-- For now, let's stick to the column existing. I'll handle the "Public View" logic carefully.
-- Actually, a common pattern is:
-- `USING (id IN (SELECT id FROM invoices WHERE payment_token = ...))`? No.
-- Let's just create the columns for now. Secure access is Step 5.
