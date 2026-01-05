-- Create Enums (Idempotent)
DO $$ BEGIN CREATE TYPE payment_method_type AS ENUM ('card', 'ach'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE payment_intent_status AS ENUM ('created', 'submitted', 'succeeded', 'failed', 'canceled'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE payment_intent_kind AS ENUM ('donation', 'membership', 'event'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE schedule_status AS ENUM ('active', 'paused', 'canceled', 'completed'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE payment_method_status AS ENUM ('active', 'disabled', 'deleted'); EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 1. SOLA CUSTOMERS
CREATE TABLE IF NOT EXISTS public.sola_customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id),
    person_id UUID NOT NULL REFERENCES public.people(id),
    sola_customer_id TEXT NOT NULL,
    customer_number TEXT,
    email TEXT,
    name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(shul_id, sola_customer_id),
    UNIQUE(shul_id, person_id) -- One Sola profile per person per shul
);

-- 2. SOLA PAYMENT METHODS
CREATE TABLE IF NOT EXISTS public.sola_payment_methods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id),
    person_id UUID NOT NULL REFERENCES public.people(id),
    sola_customer_id TEXT NOT NULL, -- references sola_customers.sola_customer_id logically, but handled via person link
    sola_payment_method_id TEXT NOT NULL,
    type payment_method_type NOT NULL,
    label TEXT, -- "Visa 4242"
    brand TEXT, -- "Visa"
    bank_name TEXT, -- "Chase"
    last4 TEXT,
    exp_month TEXT,
    exp_year TEXT,
    is_default BOOLEAN DEFAULT false,
    status payment_method_status DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(shul_id, sola_payment_method_id)
);

-- 3. SOLA SCHEDULES
CREATE TABLE IF NOT EXISTS public.sola_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id),
    person_id UUID NOT NULL REFERENCES public.people(id),
    sola_schedule_id TEXT NOT NULL,
    sola_payment_method_id TEXT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    currency TEXT DEFAULT 'USD',
    interval_type TEXT NOT NULL, -- 'month', 'week', etc.
    interval_count INTEGER DEFAULT 1,
    next_run_date DATE,
    status schedule_status DEFAULT 'active',
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(shul_id, sola_schedule_id)
);

-- 4. PAYMENT INTENTS (Audit Log)
CREATE TABLE IF NOT EXISTS public.payment_intents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id),
    person_id UUID NOT NULL REFERENCES public.people(id),
    kind payment_intent_kind NOT NULL,
    campaign_id UUID REFERENCES public.campaigns(id),
    membership_plan_id UUID, -- Future FK
    amount DECIMAL(10, 2) NOT NULL,
    currency TEXT DEFAULT 'USD',
    is_recurring BOOLEAN DEFAULT false,
    schedule_id UUID REFERENCES public.sola_schedules(id),
    payment_method_id UUID REFERENCES public.sola_payment_methods(id),
    status payment_intent_status DEFAULT 'created',
    provider TEXT DEFAULT 'sola',
    provider_ref TEXT, -- Transaction ID / xRefNum
    failure_code TEXT,
    failure_message TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. PAYMENT EVENTS (Webhook Log)
CREATE TABLE IF NOT EXISTS public.payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id),
    intent_id UUID REFERENCES public.payment_intents(id),
    event_type TEXT NOT NULL,
    payload_json JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.sola_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sola_payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sola_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies (Simplified for Initial Setup)
-- Admin Access: Can view all in their shul
DROP POLICY IF EXISTS "Admins view shul customers" ON public.sola_customers;
CREATE POLICY "Admins view shul customers" ON public.sola_customers FOR SELECT USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));
DROP POLICY IF EXISTS "Admins view shul methods" ON public.sola_payment_methods;
CREATE POLICY "Admins view shul methods" ON public.sola_payment_methods FOR SELECT USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));
DROP POLICY IF EXISTS "Admins view shul schedules" ON public.sola_schedules;
CREATE POLICY "Admins view shul schedules" ON public.sola_schedules FOR SELECT USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));
DROP POLICY IF EXISTS "Admins view shul intents" ON public.payment_intents;
CREATE POLICY "Admins view shul intents" ON public.payment_intents FOR SELECT USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));
DROP POLICY IF EXISTS "Admins view shul events" ON public.payment_events;
CREATE POLICY "Admins view shul events" ON public.payment_events FOR SELECT USING (shul_id IN (SELECT shul_id FROM public.users WHERE id = auth.uid()));

-- Member Access: Can view THEIR OWN records
DROP POLICY IF EXISTS "Members view own customers" ON public.sola_customers;
CREATE POLICY "Members view own customers" ON public.sola_customers FOR SELECT USING (person_id IN (SELECT person_id FROM public.users WHERE id = auth.uid()));
DROP POLICY IF EXISTS "Members view own methods" ON public.sola_payment_methods;
CREATE POLICY "Members view own methods" ON public.sola_payment_methods FOR SELECT USING (person_id IN (SELECT person_id FROM public.users WHERE id = auth.uid()));
DROP POLICY IF EXISTS "Members view own schedules" ON public.sola_schedules;
CREATE POLICY "Members view own schedules" ON public.sola_schedules FOR SELECT USING (person_id IN (SELECT person_id FROM public.users WHERE id = auth.uid()));
DROP POLICY IF EXISTS "Members view own intents" ON public.payment_intents;
CREATE POLICY "Members view own intents" ON public.payment_intents FOR SELECT USING (person_id IN (SELECT person_id FROM public.users WHERE id = auth.uid()));

-- Triggers for Updated At
CREATE OR REPLACE TRIGGER update_sola_customers_modtime BEFORE UPDATE ON public.sola_customers FOR EACH ROW EXECUTE PROCEDURE public.update_updated_at_column();
CREATE OR REPLACE TRIGGER update_sola_payment_methods_modtime BEFORE UPDATE ON public.sola_payment_methods FOR EACH ROW EXECUTE PROCEDURE public.update_updated_at_column();
CREATE OR REPLACE TRIGGER update_sola_schedules_modtime BEFORE UPDATE ON public.sola_schedules FOR EACH ROW EXECUTE PROCEDURE public.update_updated_at_column();
CREATE OR REPLACE TRIGGER update_payment_intents_modtime BEFORE UPDATE ON public.payment_intents FOR EACH ROW EXECUTE PROCEDURE public.update_updated_at_column();
