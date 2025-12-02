-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create enum types
CREATE TYPE app_role AS ENUM ('super_admin', 'shul_admin', 'gabbai', 'accountant', 'webmaster', 'member');
CREATE TYPE payment_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'refunded');
CREATE TYPE invoice_status AS ENUM ('draft', 'sent', 'paid', 'partial', 'overdue', 'cancelled');
CREATE TYPE subscription_status AS ENUM ('active', 'paused', 'cancelled', 'expired');
CREATE TYPE processor_type AS ENUM ('stripe', 'charity', 'paypal', 'other');

-- ============================================================================
-- CORE TABLES
-- ============================================================================

-- Shuls (Tenants)
CREATE TABLE public.shuls (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    custom_domain TEXT,
    logo_url TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    zip TEXT,
    country TEXT DEFAULT 'USA',
    phone TEXT,
    email TEXT,
    website TEXT,
    timezone TEXT DEFAULT 'America/New_York',
    settings JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- People (Members/Donors)
CREATE TABLE public.people (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    hebrew_name TEXT,
    email TEXT,
    phone TEXT,
    mobile TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    zip TEXT,
    country TEXT,
    date_of_birth DATE,
    hebrew_birthday TEXT,
    yahrzeit_date DATE,
    yahrzeit_hebrew TEXT,
    anniversary_date DATE,
    spouse_id UUID REFERENCES public.people(id),
    parent_family_id UUID REFERENCES public.people(id),
    balance DECIMAL(10,2) DEFAULT 0,
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Users (Login accounts)
CREATE TABLE public.users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    person_id UUID REFERENCES public.people(id) ON DELETE SET NULL,
    shul_id UUID REFERENCES public.shuls(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- User Roles (SEPARATE TABLE for security)
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    role app_role NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(user_id, shul_id, role)
);

-- ============================================================================
-- FINANCIAL TABLES
-- ============================================================================

-- Campaigns (Membership, Building Fund, etc.)
CREATE TABLE public.campaigns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    campaign_type TEXT, -- 'membership', 'building_fund', 'rav', 'kibbudim', 'general'
    goal_amount DECIMAL(10,2),
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN DEFAULT true,
    settings JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Items (Products/Services linked to campaigns)
CREATE TABLE public.items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    description TEXT,
    item_type TEXT, -- 'membership', 'aliyah', 'hall_rental', 'product', 'donation'
    price DECIMAL(10,2),
    is_taxable BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Payment Processors
CREATE TABLE public.payment_processors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    processor_type processor_type NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Processor Accounts (per shul)
CREATE TABLE public.processor_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    processor_id UUID NOT NULL REFERENCES public.payment_processors(id) ON DELETE CASCADE,
    account_name TEXT NOT NULL,
    api_key_encrypted TEXT,
    settings JSONB DEFAULT '{}'::jsonb,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(shul_id, processor_id, account_name)
);

-- Campaign Processors (which processor for which campaign)
CREATE TABLE public.campaign_processors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    processor_account_id UUID NOT NULL REFERENCES public.processor_accounts(id) ON DELETE CASCADE,
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(campaign_id, processor_account_id)
);

-- Invoices
CREATE TABLE public.invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
    invoice_number TEXT NOT NULL,
    invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE,
    status invoice_status DEFAULT 'draft',
    subtotal DECIMAL(10,2) DEFAULT 0,
    tax_amount DECIMAL(10,2) DEFAULT 0,
    total_amount DECIMAL(10,2) DEFAULT 0,
    amount_paid DECIMAL(10,2) DEFAULT 0,
    balance_due DECIMAL(10,2) DEFAULT 0,
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(shul_id, invoice_number)
);

-- Invoice Items
CREATE TABLE public.invoice_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    item_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
    campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    quantity DECIMAL(10,2) DEFAULT 1,
    unit_price DECIMAL(10,2) NOT NULL,
    tax_rate DECIMAL(5,2) DEFAULT 0,
    total_amount DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Payments
CREATE TABLE public.payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
    processor_account_id UUID REFERENCES public.processor_accounts(id) ON DELETE SET NULL,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount DECIMAL(10,2) NOT NULL,
    payment_method TEXT, -- 'credit_card', 'check', 'cash', 'bank_transfer'
    reference_number TEXT,
    status payment_status DEFAULT 'pending',
    processor_transaction_id TEXT,
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Payment Applications (linking payments to invoices)
CREATE TABLE public.payment_applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Subscriptions
CREATE TABLE public.subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    processor_account_id UUID REFERENCES public.processor_accounts(id) ON DELETE SET NULL,
    subscription_name TEXT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    frequency TEXT NOT NULL, -- 'monthly', 'yearly', 'quarterly'
    start_date DATE NOT NULL,
    end_date DATE,
    next_billing_date DATE,
    status subscription_status DEFAULT 'active',
    processor_subscription_id TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- UTILITY TABLES
-- ============================================================================

-- Tags
CREATE TABLE public.tags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT DEFAULT '#6B7280',
    category TEXT, -- 'people', 'financial', 'events', 'general'
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(shul_id, name, category)
);

-- Tag Assignments
CREATE TABLE public.tag_assignments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tag_id UUID NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL, -- 'person', 'invoice', 'payment', 'subscription', 'kibbud'
    entity_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(tag_id, entity_type, entity_id)
);

-- Attachments
CREATE TABLE public.attachments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_type TEXT,
    file_size INTEGER,
    storage_path TEXT NOT NULL,
    uploaded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Attachment Links
CREATE TABLE public.attachment_links (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    attachment_id UUID NOT NULL REFERENCES public.attachments(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL, -- 'person', 'invoice', 'payment', 'campaign'
    entity_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Settings
CREATE TABLE public.settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shul_id UUID NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
    setting_key TEXT NOT NULL,
    setting_value JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(shul_id, setting_key)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

CREATE INDEX idx_people_shul_id ON public.people(shul_id);
CREATE INDEX idx_people_email ON public.people(email);
CREATE INDEX idx_people_spouse_id ON public.people(spouse_id);
CREATE INDEX idx_users_person_id ON public.users(person_id);
CREATE INDEX idx_users_shul_id ON public.users(shul_id);
CREATE INDEX idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX idx_user_roles_shul_id ON public.user_roles(shul_id);
CREATE INDEX idx_campaigns_shul_id ON public.campaigns(shul_id);
CREATE INDEX idx_items_shul_id ON public.items(shul_id);
CREATE INDEX idx_items_campaign_id ON public.items(campaign_id);
CREATE INDEX idx_invoices_shul_id ON public.invoices(shul_id);
CREATE INDEX idx_invoices_person_id ON public.invoices(person_id);
CREATE INDEX idx_invoice_items_invoice_id ON public.invoice_items(invoice_id);
CREATE INDEX idx_payments_shul_id ON public.payments(shul_id);
CREATE INDEX idx_payments_person_id ON public.payments(person_id);
CREATE INDEX idx_subscriptions_shul_id ON public.subscriptions(shul_id);
CREATE INDEX idx_subscriptions_person_id ON public.subscriptions(person_id);
CREATE INDEX idx_tags_shul_id ON public.tags(shul_id);
CREATE INDEX idx_tag_assignments_entity ON public.tag_assignments(entity_type, entity_id);

-- ============================================================================
-- TRIGGERS FOR UPDATED_AT
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_shuls_updated_at BEFORE UPDATE ON public.shuls
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_people_updated_at BEFORE UPDATE ON public.people
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_campaigns_updated_at BEFORE UPDATE ON public.campaigns
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_items_updated_at BEFORE UPDATE ON public.items
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_invoices_updated_at BEFORE UPDATE ON public.invoices
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_processor_accounts_updated_at BEFORE UPDATE ON public.processor_accounts
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_settings_updated_at BEFORE UPDATE ON public.settings
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- SECURITY DEFINER FUNCTIONS (to avoid RLS recursion)
-- ============================================================================

-- Check if user has a specific role
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id AND role = _role
    )
$$;

-- Get user's shul_id
CREATE OR REPLACE FUNCTION public.get_user_shul_id(_user_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT shul_id
    FROM public.users
    WHERE id = _user_id
    LIMIT 1
$$;

-- Check if user belongs to specific shul
CREATE OR REPLACE FUNCTION public.user_in_shul(_user_id UUID, _shul_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.users
        WHERE id = _user_id AND shul_id = _shul_id
    )
$$;

-- ============================================================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.shuls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_processors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processor_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_processors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tag_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachment_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- Shuls policies
CREATE POLICY "Super admins can manage all shuls" ON public.shuls
    FOR ALL USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Users can view their own shul" ON public.shuls
    FOR SELECT USING (id = public.get_user_shul_id(auth.uid()));

-- People policies
CREATE POLICY "Users can view people in their shul" ON public.people
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins and gabbaim can manage people" ON public.people
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND (
            public.has_role(auth.uid(), 'shul_admin') OR
            public.has_role(auth.uid(), 'gabbai')
        )
    );

-- Users policies
CREATE POLICY "Users can view their own user record" ON public.users
    FOR SELECT USING (id = auth.uid());

CREATE POLICY "Admins can manage users in their shul" ON public.users
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND
        public.has_role(auth.uid(), 'shul_admin')
    );

-- User roles policies
CREATE POLICY "Users can view roles in their shul" ON public.user_roles
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins can manage roles in their shul" ON public.user_roles
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND
        public.has_role(auth.uid(), 'shul_admin')
    );

-- Campaigns policies
CREATE POLICY "Users can view campaigns in their shul" ON public.campaigns
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins can manage campaigns" ON public.campaigns
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND
        public.has_role(auth.uid(), 'shul_admin')
    );

-- Items policies
CREATE POLICY "Users can view items in their shul" ON public.items
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins can manage items" ON public.items
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND
        public.has_role(auth.uid(), 'shul_admin')
    );

-- Payment processors (global visibility)
CREATE POLICY "Anyone can view payment processors" ON public.payment_processors
    FOR SELECT USING (true);

CREATE POLICY "Super admins can manage processors" ON public.payment_processors
    FOR ALL USING (public.has_role(auth.uid(), 'super_admin'));

-- Processor accounts policies
CREATE POLICY "Users can view processor accounts in their shul" ON public.processor_accounts
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins can manage processor accounts" ON public.processor_accounts
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND
        public.has_role(auth.uid(), 'shul_admin')
    );

-- Campaign processors (inherit from campaign)
CREATE POLICY "Users can view campaign processors" ON public.campaign_processors
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.campaigns
            WHERE campaigns.id = campaign_processors.campaign_id
            AND public.user_in_shul(auth.uid(), campaigns.shul_id)
        )
    );

-- Invoices policies
CREATE POLICY "Users can view invoices in their shul" ON public.invoices
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins and accountants can manage invoices" ON public.invoices
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND (
            public.has_role(auth.uid(), 'shul_admin') OR
            public.has_role(auth.uid(), 'accountant')
        )
    );

-- Invoice items (inherit from invoice)
CREATE POLICY "Users can view invoice items" ON public.invoice_items
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.invoices
            WHERE invoices.id = invoice_items.invoice_id
            AND public.user_in_shul(auth.uid(), invoices.shul_id)
        )
    );

-- Payments policies
CREATE POLICY "Users can view payments in their shul" ON public.payments
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins and accountants can manage payments" ON public.payments
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND (
            public.has_role(auth.uid(), 'shul_admin') OR
            public.has_role(auth.uid(), 'accountant')
        )
    );

-- Payment applications (inherit from payment)
CREATE POLICY "Users can view payment applications" ON public.payment_applications
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.payments
            WHERE payments.id = payment_applications.payment_id
            AND public.user_in_shul(auth.uid(), payments.shul_id)
        )
    );

-- Subscriptions policies
CREATE POLICY "Users can view subscriptions in their shul" ON public.subscriptions
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins can manage subscriptions" ON public.subscriptions
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND (
            public.has_role(auth.uid(), 'shul_admin') OR
            public.has_role(auth.uid(), 'accountant')
        )
    );

-- Tags policies
CREATE POLICY "Users can view tags in their shul" ON public.tags
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins can manage tags" ON public.tags
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND
        public.has_role(auth.uid(), 'shul_admin')
    );

-- Tag assignments (inherit permissions from entity)
CREATE POLICY "Users can view tag assignments in their shul" ON public.tag_assignments
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.tags
            WHERE tags.id = tag_assignments.tag_id
            AND public.user_in_shul(auth.uid(), tags.shul_id)
        )
    );

-- Attachments policies
CREATE POLICY "Users can view attachments in their shul" ON public.attachments
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Users can upload attachments" ON public.attachments
    FOR INSERT WITH CHECK (public.user_in_shul(auth.uid(), shul_id));

-- Attachment links (inherit from attachment)
CREATE POLICY "Users can view attachment links" ON public.attachment_links
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.attachments
            WHERE attachments.id = attachment_links.attachment_id
            AND public.user_in_shul(auth.uid(), attachments.shul_id)
        )
    );

-- Settings policies
CREATE POLICY "Users can view settings in their shul" ON public.settings
    FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins can manage settings" ON public.settings
    FOR ALL USING (
        public.user_in_shul(auth.uid(), shul_id) AND
        public.has_role(auth.uid(), 'shul_admin')
    );

-- ============================================================================
-- TRIGGER TO CREATE USER RECORD ON SIGNUP
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_shul_id UUID;
    v_shul_slug TEXT;
BEGIN
    -- Extract shul info from metadata
    v_shul_slug := LOWER(TRIM(REPLACE(NEW.raw_user_meta_data->>'shul_name', ' ', '-')));
    
    -- Check if shul exists by similar name
    SELECT id INTO v_shul_id
    FROM public.shuls
    WHERE slug = v_shul_slug
    LIMIT 1;
    
    -- If no shul exists, create one
    IF v_shul_id IS NULL THEN
        INSERT INTO public.shuls (name, slug)
        VALUES (
            NEW.raw_user_meta_data->>'shul_name',
            v_shul_slug
        )
        RETURNING id INTO v_shul_id;
    END IF;
    
    -- Create user record
    INSERT INTO public.users (id, person_id, shul_id, email, full_name)
    VALUES (
        NEW.id,
        NULL, -- Will be linked to person later
        v_shul_id,
        NEW.email,
        NEW.raw_user_meta_data->>'full_name'
    );
    
    -- Assign shul_admin role to first user of the shul
    INSERT INTO public.user_roles (user_id, shul_id, role)
    VALUES (NEW.id, v_shul_id, 'shul_admin');
    
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();