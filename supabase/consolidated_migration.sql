-- ==========================================
-- CONSOLIDATED MIGRATION SCRIPT (SAFE TO RUN MULTIPLE TIMES)
-- ==========================================

-- ==========================================
-- 1. EVENTS MODULE
-- ==========================================

-- Create Events Table
CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    title TEXT NOT NULL,
    description TEXT,
    start_date TIMESTAMPTZ NOT NULL,
    end_date TIMESTAMPTZ,
    location_name TEXT,
    location_address TEXT,
    is_public BOOLEAN DEFAULT false,
    image_url TEXT,
    registration_enabled BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create Event Tickets Table
CREATE TABLE IF NOT EXISTS event_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    price NUMERIC NOT NULL DEFAULT 0,
    capacity INTEGER,
    limit_per_order INTEGER DEFAULT 10,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Create Event Registrations Table
CREATE TABLE IF NOT EXISTS event_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    event_id UUID NOT NULL REFERENCES events(id),
    ticket_id UUID REFERENCES event_tickets(id),
    person_id UUID REFERENCES people(id),
    first_name TEXT,
    last_name TEXT,
    email TEXT,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'confirmed',
    payment_status TEXT DEFAULT 'unpaid',
    total_amount NUMERIC NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_registrations ENABLE ROW LEVEL SECURITY;

-- Events Policies (DROP FIRST FOR SAFETY)
DROP POLICY IF EXISTS "Public events are viewable by everyone" ON events;
CREATE POLICY "Public events are viewable by everyone" ON events
    FOR SELECT USING (is_public = true);

DROP POLICY IF EXISTS "Admins can manage shul events" ON events;
CREATE POLICY "Admins can manage shul events" ON events
    FOR ALL
    USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.shul_id = events.shul_id));

-- Ticket Policies
DROP POLICY IF EXISTS "Tickets viewable if event viewable" ON event_tickets;
CREATE POLICY "Tickets viewable if event viewable" ON event_tickets
    FOR SELECT
    USING (EXISTS (SELECT 1 FROM events WHERE events.id = event_tickets.event_id));

DROP POLICY IF EXISTS "Admins can manage tickets" ON event_tickets;
CREATE POLICY "Admins can manage tickets" ON event_tickets
    FOR ALL
    USING (EXISTS (SELECT 1 FROM events JOIN user_roles ON user_roles.shul_id = events.shul_id WHERE events.id = event_tickets.event_id AND user_roles.user_id = auth.uid()));

-- Registration Policies
DROP POLICY IF EXISTS "Admins can view all registrations" ON event_registrations;
CREATE POLICY "Admins can view all registrations" ON event_registrations
    FOR SELECT
    USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.shul_id = event_registrations.shul_id));

DROP POLICY IF EXISTS "Public can create registrations" ON event_registrations;
CREATE POLICY "Public can create registrations" ON event_registrations
    FOR INSERT
    WITH CHECK (true);


-- ==========================================
-- 2. STATEMENTS MODULE (RPC)
-- ==========================================

CREATE OR REPLACE FUNCTION get_statement_data(
    p_shul_id uuid,
    p_person_id uuid,
    p_start_date timestamptz,
    p_end_date timestamptz
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_opening_invoiced numeric := 0;
    v_opening_paid numeric := 0;
    v_opening_balance numeric := 0;
    v_transactions json;
BEGIN
    SELECT COALESCE(SUM(total_amount), 0) INTO v_opening_invoiced
    FROM invoices
    WHERE shul_id = p_shul_id AND customer_id = p_person_id AND created_at < p_start_date AND status != 'cancelled';

    SELECT COALESCE(SUM(amount), 0) INTO v_opening_paid
    FROM payments
    WHERE shul_id = p_shul_id AND person_id = p_person_id AND payment_date < p_start_date::date AND status = 'completed';

    v_opening_balance := v_opening_invoiced - v_opening_paid;

    WITH invoice_txns AS (
        SELECT id, created_at as date, 'invoice' as type, title as description, total_amount as amount, (total_amount) as effect
        FROM invoices
        WHERE shul_id = p_shul_id AND customer_id = p_person_id AND created_at >= p_start_date AND created_at <= p_end_date AND status != 'cancelled'
    ),
    payment_txns AS (
        SELECT id, payment_date::timestamptz as date, 'payment' as type, COALESCE(notes, 'Payment') as description, amount, (-amount) as effect
        FROM payments
        WHERE shul_id = p_shul_id AND person_id = p_person_id AND payment_date >= p_start_date::date AND payment_date <= p_end_date::date AND status = 'completed'
    ),
    combined_txns AS (
        SELECT * FROM invoice_txns UNION ALL SELECT * FROM payment_txns ORDER BY date ASC
    )
    SELECT json_agg(combined_txns) INTO v_transactions FROM combined_txns;

    RETURN json_build_object('opening_balance', v_opening_balance, 'transactions', COALESCE(v_transactions, '[]'::json));
END;
$$;


-- ==========================================
-- 3. ACCOUNTS PAYABLE MODULE
-- ==========================================

CREATE TABLE IF NOT EXISTS vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    name TEXT NOT NULL,
    contact_name TEXT,
    email TEXT,
    phone TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    zip TEXT,
    account_number TEXT,
    tax_id TEXT,
    notes TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    vendor_id UUID NOT NULL REFERENCES vendors(id),
    bill_number TEXT,
    amount NUMERIC NOT NULL DEFAULT 0,
    due_date DATE,
    date_received DATE DEFAULT CURRENT_DATE,
    status TEXT NOT NULL DEFAULT 'draft',
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bill_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    bill_id UUID NOT NULL REFERENCES bills(id),
    amount NUMERIC NOT NULL,
    payment_date DATE DEFAULT CURRENT_DATE,
    payment_method TEXT,
    reference_number TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE bill_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage vendors" ON vendors;
CREATE POLICY "Admins can manage vendors" ON vendors FOR ALL USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.shul_id = vendors.shul_id));

DROP POLICY IF EXISTS "Admins can manage bills" ON bills;
CREATE POLICY "Admins can manage bills" ON bills FOR ALL USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.shul_id = bills.shul_id));

DROP POLICY IF EXISTS "Admins can manage bill payments" ON bill_payments;
CREATE POLICY "Admins can manage bill payments" ON bill_payments FOR ALL USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.shul_id = bill_payments.shul_id));


-- ==========================================
-- 4. COMMUNICATIONS MODULE
-- ==========================================

CREATE TABLE IF NOT EXISTS communication_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('email', 'sms')),
    subject TEXT,
    content TEXT NOT NULL,
    audience_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'draft',
    scheduled_for TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS communication_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES communication_jobs(id),
    person_id UUID REFERENCES people(id),
    email TEXT,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    error_message TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE communication_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE communication_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage communication jobs" ON communication_jobs;
CREATE POLICY "Admins can manage communication jobs" ON communication_jobs FOR ALL USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.shul_id = communication_jobs.shul_id));

DROP POLICY IF EXISTS "Admins can view communication logs" ON communication_logs;
CREATE POLICY "Admins can view communication logs" ON communication_logs FOR SELECT USING (EXISTS (SELECT 1 FROM communication_jobs JOIN user_roles ON user_roles.shul_id = communication_jobs.shul_id WHERE communication_jobs.id = communication_logs.job_id AND user_roles.user_id = auth.uid()));
