CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";
CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";
CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "public";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "plpgsql" WITH SCHEMA "pg_catalog";
CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";
BEGIN;

--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 18.1

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: app_role; Type: TYPE; Schema: public; Owner: -
--

DO $$ BEGIN
    CREATE TYPE public.app_role AS ENUM (
        'super_admin',
        'shul_admin',
        'gabbai',
        'accountant',
        'webmaster',
        'member'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;


--
-- Name: invoice_status; Type: TYPE; Schema: public; Owner: -
--

DO $$ BEGIN
    CREATE TYPE public.invoice_status AS ENUM (
        'draft',
        'sent',
        'paid',
        'partial',
        'overdue',
        'cancelled'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;


--
-- Name: payment_status; Type: TYPE; Schema: public; Owner: -
--

DO $$ BEGIN
    CREATE TYPE public.payment_status AS ENUM (
        'pending',
        'processing',
        'completed',
        'failed',
        'refunded'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;


--
-- Name: processor_type; Type: TYPE; Schema: public; Owner: -
--

DO $$ BEGIN
    CREATE TYPE public.processor_type AS ENUM (
        'stripe',
        'charity',
        'paypal',
        'other',
        'cardknox'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;


--
-- Name: subscription_status; Type: TYPE; Schema: public; Owner: -
--

DO $$ BEGIN
    CREATE TYPE public.subscription_status AS ENUM (
        'active',
        'paused',
        'cancelled',
        'expired'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;


--
-- Name: decrypt_processor_credentials(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION public.decrypt_processor_credentials(p_processor_account_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_key_id UUID;
  v_secret_name TEXT;
  v_decrypted TEXT;
BEGIN
  -- Get the secret reference
  SELECT key_id, encrypted_credentials
  INTO v_key_id, v_secret_name
  FROM processor_accounts
  WHERE id = p_processor_account_id;

  IF v_key_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Retrieve decrypted secret from vault
  SELECT decrypted_secret INTO v_decrypted
  FROM vault.decrypted_secrets
  WHERE id = v_key_id;

  IF v_decrypted IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN v_decrypted::JSONB;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Decryption error: %', SQLERRM;
    RETURN NULL;
END;
$$;


--
-- Name: encrypt_processor_credentials(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION public.encrypt_processor_credentials(p_processor_account_id uuid, p_credentials jsonb) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_secret_id UUID;
  v_secret_name TEXT;
  v_existing_secret_id UUID;
BEGIN
  v_secret_name := 'processor_creds_' || p_processor_account_id::TEXT;
  
  -- Check if a secret already exists for this processor
  SELECT id INTO v_existing_secret_id
  FROM vault.secrets
  WHERE name = v_secret_name
  LIMIT 1;
  
  IF v_existing_secret_id IS NOT NULL THEN
    -- Update existing secret
    PERFORM vault.update_secret(
      v_existing_secret_id,
      p_credentials::TEXT,
      v_secret_name,
      'Encrypted credentials for processor account'
    );
    v_secret_id := v_existing_secret_id;
  ELSE
    -- Create new secret
    v_secret_id := vault.create_secret(
      p_credentials::TEXT,
      v_secret_name,
      'Encrypted credentials for processor account'
    );
  END IF;

  -- Store the secret reference in processor_accounts
  UPDATE processor_accounts
  SET 
    key_id = v_secret_id,
    encrypted_credentials = v_secret_name,
    nonce = NULL
  WHERE id = p_processor_account_id;

  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Encryption error: %', SQLERRM;
    RETURN FALSE;
END;
$$;


--
-- Name: get_user_shul_id(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION public.get_user_shul_id(_user_id uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
    SELECT shul_id
    FROM public.users
    WHERE id = _user_id
    LIMIT 1
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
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


--
-- Name: has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id AND role = _role
    )
$$;


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


--
-- Name: user_in_shul(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION public.user_in_shul(_user_id uuid, _shul_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.users
        WHERE id = _user_id AND shul_id = _shul_id
    )
$$;


SET default_table_access_method = heap;

--
-- Name: attachment_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.attachment_links (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    attachment_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.attachments (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    file_name text NOT NULL,
    file_type text,
    file_size integer,
    storage_path text NOT NULL,
    uploaded_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: campaign_processors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.campaign_processors (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    campaign_id uuid NOT NULL,
    processor_account_id uuid NOT NULL,
    is_primary boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: campaigns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.campaigns (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    name text NOT NULL,
    description text,
    campaign_type text,
    goal_amount numeric(10,2),
    start_date date,
    end_date date,
    is_active boolean DEFAULT true,
    settings jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    legacy_name text
);


--
-- Name: form_fields; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.form_fields (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    form_id uuid NOT NULL,
    field_type text NOT NULL,
    field_label text NOT NULL,
    field_options jsonb,
    is_required boolean DEFAULT false,
    display_order integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: forms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.forms (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shul_id uuid NOT NULL,
    name text NOT NULL,
    description text,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: invoice_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.invoice_items (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    invoice_id uuid NOT NULL,
    item_id uuid,
    campaign_id uuid,
    description text NOT NULL,
    quantity numeric(10,2) DEFAULT 1,
    unit_price numeric(10,2) NOT NULL,
    tax_rate numeric(5,2) DEFAULT 0,
    total_amount numeric(10,2) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    legacy_item_name text,
    parsha_chodesh text,
    event_date date,
    legacy_name text,
    legacy_first_name text,
    legacy_last_name text,
    legacy_phone text,
    legacy_mobile text,
    legacy_for_invoice text,
    legacy_campaign text,
    notes text,
    legacy_tags text,
    line_total numeric(10,2)
);


--
-- Name: invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.invoices (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    person_id uuid NOT NULL,
    invoice_number text NOT NULL,
    invoice_date date DEFAULT CURRENT_DATE NOT NULL,
    due_date date,
    status public.invoice_status DEFAULT 'draft'::public.invoice_status,
    subtotal numeric(10,2) DEFAULT 0,
    tax_amount numeric(10,2) DEFAULT 0,
    total_amount numeric(10,2) DEFAULT 0,
    amount_paid numeric(10,2) DEFAULT 0,
    balance_due numeric(10,2) DEFAULT 0,
    notes text,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    legacy_invoice_number text,
    legacy_name text,
    legacy_first_name text,
    legacy_last_name text,
    legacy_email text,
    legacy_phone text,
    legacy_cell text,
    legacy_campaign text,
    legacy_tags text,
    paid boolean
);


--
-- Name: items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.items (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    campaign_id uuid,
    name text NOT NULL,
    description text,
    item_type text,
    price numeric(10,2),
    is_taxable boolean DEFAULT false,
    is_active boolean DEFAULT true,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    legacy_name text,
    hebrew_description text,
    default_campaign_id uuid,
    is_kibbud boolean DEFAULT false
);


--
-- Name: kibbud_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.kibbud_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shul_id uuid NOT NULL,
    name text NOT NULL,
    item_id uuid,
    default_campaign_id uuid,
    default_price numeric(10,2),
    kibbud_tag text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: kibbudim; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.kibbudim (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shul_id uuid NOT NULL,
    legacy_member text,
    legacy_kibbud text,
    parsha_chodesh text,
    year integer,
    event_date date,
    mi_sheberach text,
    legacy_bought_by text,
    price numeric(10,2),
    reason text,
    kibbud_tag text,
    member_id uuid,
    bought_by_id uuid,
    kibbud_type_id uuid,
    campaign_id uuid,
    invoice_id uuid,
    invoice_line_item_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: minyan_schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.minyan_schedules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shul_id uuid NOT NULL,
    day_type text NOT NULL,
    service_type text NOT NULL,
    "time" text NOT NULL,
    is_zman boolean DEFAULT false,
    notes text,
    sort_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: payment_applications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.payment_applications (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    payment_id uuid NOT NULL,
    invoice_id uuid NOT NULL,
    amount numeric(10,2) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: payment_methods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.payment_methods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    person_id uuid NOT NULL,
    processor_account_id uuid NOT NULL,
    sola_customer_id text,
    sola_payment_method_id text,
    last4 text,
    brand text,
    exp_month integer,
    exp_year integer,
    cardholder_name text,
    is_default boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: payment_processors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.payment_processors (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    name text NOT NULL,
    processor_type public.processor_type NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.payments (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    person_id uuid NOT NULL,
    campaign_id uuid,
    processor_account_id uuid,
    payment_date date DEFAULT CURRENT_DATE NOT NULL,
    amount numeric(10,2) NOT NULL,
    payment_method text,
    reference_number text,
    status public.payment_status DEFAULT 'pending'::public.payment_status,
    processor_transaction_id text,
    notes text,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    legacy_payment_id text,
    type text,
    legacy_name text,
    legacy_phone text,
    legacy_mobile text,
    legacy_email text,
    legacy_for_invoice text,
    legacy_subscription text,
    legacy_campaigns text,
    legacy_tags text,
    sent_to_quickbooks boolean,
    convenience_fee numeric(10,2),
    person_notes text,
    legacy_processor_account text,
    payment_identifier text
);


--
-- Name: people; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.people (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    first_name text NOT NULL,
    last_name text NOT NULL,
    hebrew_name text,
    email text,
    phone text,
    mobile text,
    address text,
    city text,
    state text,
    zip text,
    country text,
    date_of_birth date,
    hebrew_birthday text,
    yahrzeit_date date,
    yahrzeit_hebrew text,
    anniversary_date date,
    spouse_id uuid,
    parent_family_id uuid,
    balance numeric(10,2) DEFAULT 0,
    notes text,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    legacy_id text,
    legacy_name text,
    title text,
    spouse_title text,
    spouse_first_name text,
    spouse_last_name text,
    cell text,
    company text,
    sms_enabled boolean,
    gender text,
    street_address text,
    address_line_2 text,
    hebrew_last_name text,
    kohen_levi_yisroel text,
    tags_raw text,
    subscriptions_raw text,
    last_donation numeric(10,2),
    last_donation_date date,
    last_login timestamp with time zone
);


--
-- Name: processor_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.processor_accounts (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    processor_id uuid NOT NULL,
    account_name text NOT NULL,
    api_key_encrypted text,
    settings jsonb DEFAULT '{}'::jsonb,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    key_id uuid,
    encrypted_credentials text,
    nonce text
);


--
-- Name: seat_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.seat_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    seating_chart_id uuid NOT NULL,
    seat_label text NOT NULL,
    person_id uuid,
    language text DEFAULT 'english'::text,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: seating_charts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.seating_charts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shul_id uuid NOT NULL,
    name text NOT NULL,
    rows integer DEFAULT 8 NOT NULL,
    columns integer DEFAULT 9 NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.settings (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    setting_key text NOT NULL,
    setting_value jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: shuls; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.shuls (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    custom_domain text,
    logo_url text,
    address text,
    city text,
    state text,
    zip text,
    country text DEFAULT 'USA'::text,
    phone text,
    email text,
    website text,
    timezone text DEFAULT 'America/New_York'::text,
    settings jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: subscription_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.subscription_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shul_id uuid NOT NULL,
    name text NOT NULL,
    price numeric(10,2),
    recurring_period text,
    active boolean DEFAULT true,
    auto_renew boolean DEFAULT false,
    is_default boolean DEFAULT false,
    "group" text,
    description text,
    hidden boolean DEFAULT false,
    sort_order integer,
    legacy_name text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.subscriptions (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    person_id uuid NOT NULL,
    campaign_id uuid NOT NULL,
    processor_account_id uuid,
    subscription_name text NOT NULL,
    amount numeric(10,2) NOT NULL,
    frequency text NOT NULL,
    start_date date NOT NULL,
    end_date date,
    next_billing_date date,
    status public.subscription_status DEFAULT 'active'::public.subscription_status,
    processor_subscription_id text,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    legacy_subscription_id text,
    legacy_person_id text,
    legacy_name text,
    legacy_first_name text,
    legacy_last_name text,
    legacy_email text,
    type text,
    installments_paid integer,
    number_of_installments integer,
    legacy_campaign text,
    legacy_tags text,
    convenience_fee numeric(10,2),
    total_amount numeric(10,2),
    created_updated_on timestamp with time zone,
    legacy_phone text,
    legacy_mobile text,
    legacy_processor_account text,
    subscription_template_id uuid,
    payment_method_id uuid,
    billing_type text DEFAULT 'invoiced'::text,
    CONSTRAINT subscriptions_billing_type_check CHECK ((billing_type = ANY (ARRAY['recurring_cc'::text, 'invoiced'::text])))
);


--
-- Name: tag_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.tag_assignments (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    tag_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.tags (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    shul_id uuid NOT NULL,
    name text NOT NULL,
    color text DEFAULT '#6B7280'::text,
    category text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.user_roles (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    shul_id uuid NOT NULL,
    role public.app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS public.users (
    id uuid NOT NULL,
    person_id uuid,
    shul_id uuid,
    email text NOT NULL,
    full_name text,
    avatar_url text,
    is_active boolean DEFAULT true,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: attachment_links attachment_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.attachment_links
    ADD CONSTRAINT attachment_links_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: attachments attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.attachments
    ADD CONSTRAINT attachments_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: campaign_processors campaign_processors_campaign_id_processor_account_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.campaign_processors
    ADD CONSTRAINT campaign_processors_campaign_id_processor_account_id_key UNIQUE (campaign_id, processor_account_id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: campaign_processors campaign_processors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.campaign_processors
    ADD CONSTRAINT campaign_processors_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: campaigns campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: form_fields form_fields_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.form_fields
    ADD CONSTRAINT form_fields_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: forms forms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.forms
    ADD CONSTRAINT forms_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoice_items invoice_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.invoice_items
    ADD CONSTRAINT invoice_items_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoices invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoices invoices_shul_id_invoice_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_shul_id_invoice_number_key UNIQUE (shul_id, invoice_number);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: items items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbud_types kibbud_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbud_types
    ADD CONSTRAINT kibbud_types_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbud_types kibbud_types_shul_id_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbud_types
    ADD CONSTRAINT kibbud_types_shul_id_name_key UNIQUE (shul_id, name);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbudim kibbudim_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbudim
    ADD CONSTRAINT kibbudim_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: minyan_schedules minyan_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.minyan_schedules
    ADD CONSTRAINT minyan_schedules_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payment_applications payment_applications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payment_applications
    ADD CONSTRAINT payment_applications_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payment_methods payment_methods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payment_processors payment_processors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payment_processors
    ADD CONSTRAINT payment_processors_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: people people_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.people
    ADD CONSTRAINT people_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: processor_accounts processor_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.processor_accounts
    ADD CONSTRAINT processor_accounts_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: processor_accounts processor_accounts_shul_id_processor_id_account_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.processor_accounts
    ADD CONSTRAINT processor_accounts_shul_id_processor_id_account_name_key UNIQUE (shul_id, processor_id, account_name);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: seat_assignments seat_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.seat_assignments
    ADD CONSTRAINT seat_assignments_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: seat_assignments seat_assignments_seating_chart_id_seat_label_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.seat_assignments
    ADD CONSTRAINT seat_assignments_seating_chart_id_seat_label_key UNIQUE (seating_chart_id, seat_label);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: seating_charts seating_charts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.seating_charts
    ADD CONSTRAINT seating_charts_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: settings settings_shul_id_setting_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_shul_id_setting_key_key UNIQUE (shul_id, setting_key);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: shuls shuls_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.shuls
    ADD CONSTRAINT shuls_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: shuls shuls_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.shuls
    ADD CONSTRAINT shuls_slug_key UNIQUE (slug);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscription_templates subscription_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscription_templates
    ADD CONSTRAINT subscription_templates_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscriptions subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: tag_assignments tag_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.tag_assignments
    ADD CONSTRAINT tag_assignments_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: tag_assignments tag_assignments_tag_id_entity_type_entity_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.tag_assignments
    ADD CONSTRAINT tag_assignments_tag_id_entity_type_entity_id_key UNIQUE (tag_id, entity_type, entity_id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: tags tags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: tags tags_shul_id_name_category_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_shul_id_name_category_key UNIQUE (shul_id, name, category);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: user_roles user_roles_user_id_shul_id_role_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_shul_id_role_key UNIQUE (user_id, shul_id, role);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: idx_campaigns_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_campaigns_shul_id ON public.campaigns USING btree (shul_id);


--
-- Name: idx_invoice_items_invoice_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id ON public.invoice_items USING btree (invoice_id);


--
-- Name: idx_invoices_person_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_invoices_person_id ON public.invoices USING btree (person_id);


--
-- Name: idx_invoices_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_invoices_shul_id ON public.invoices USING btree (shul_id);


--
-- Name: idx_items_campaign_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_items_campaign_id ON public.items USING btree (campaign_id);


--
-- Name: idx_items_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_items_shul_id ON public.items USING btree (shul_id);


--
-- Name: idx_kibbudim_member; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_kibbudim_member ON public.kibbudim USING btree (member_id);


--
-- Name: idx_kibbudim_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_kibbudim_type ON public.kibbudim USING btree (kibbud_type_id);


--
-- Name: idx_payment_methods_person; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_payment_methods_person ON public.payment_methods USING btree (person_id);


--
-- Name: idx_payment_methods_processor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_payment_methods_processor ON public.payment_methods USING btree (processor_account_id);


--
-- Name: idx_payments_legacy_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_payments_legacy_id ON public.payments USING btree (legacy_payment_id);


--
-- Name: idx_payments_person_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_payments_person_id ON public.payments USING btree (person_id);


--
-- Name: idx_payments_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_payments_shul_id ON public.payments USING btree (shul_id);


--
-- Name: idx_people_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_people_email ON public.people USING btree (email);


--
-- Name: idx_people_legacy_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_people_legacy_id ON public.people USING btree (legacy_id);


--
-- Name: idx_people_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_people_shul_id ON public.people USING btree (shul_id);


--
-- Name: idx_people_spouse_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_people_spouse_id ON public.people USING btree (spouse_id);


--
-- Name: idx_processor_accounts_key_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_processor_accounts_key_id ON public.processor_accounts USING btree (key_id);


--
-- Name: idx_subscriptions_legacy_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_subscriptions_legacy_id ON public.subscriptions USING btree (legacy_subscription_id);


--
-- Name: idx_subscriptions_person_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_subscriptions_person_id ON public.subscriptions USING btree (person_id);


--
-- Name: idx_subscriptions_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_subscriptions_shul_id ON public.subscriptions USING btree (shul_id);


--
-- Name: idx_tag_assignments_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_tag_assignments_entity ON public.tag_assignments USING btree (entity_type, entity_id);


--
-- Name: idx_tags_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_tags_shul_id ON public.tags USING btree (shul_id);


--
-- Name: idx_user_roles_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_user_roles_shul_id ON public.user_roles USING btree (shul_id);


--
-- Name: idx_user_roles_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles USING btree (user_id);


--
-- Name: idx_users_person_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_users_person_id ON public.users USING btree (person_id);


--
-- Name: idx_users_shul_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS idx_users_shul_id ON public.users USING btree (shul_id);


--
-- Name: campaigns update_campaigns_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_campaigns_updated_at BEFORE UPDATE ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: forms update_forms_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_forms_updated_at BEFORE UPDATE ON public.forms FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: invoices update_invoices_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_invoices_updated_at BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: items update_items_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_items_updated_at BEFORE UPDATE ON public.items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: minyan_schedules update_minyan_schedules_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_minyan_schedules_updated_at BEFORE UPDATE ON public.minyan_schedules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: payment_methods update_payment_methods_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_payment_methods_updated_at BEFORE UPDATE ON public.payment_methods FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: payments update_payments_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: people update_people_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_people_updated_at BEFORE UPDATE ON public.people FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: processor_accounts update_processor_accounts_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_processor_accounts_updated_at BEFORE UPDATE ON public.processor_accounts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: seat_assignments update_seat_assignments_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_seat_assignments_updated_at BEFORE UPDATE ON public.seat_assignments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: seating_charts update_seating_charts_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_seating_charts_updated_at BEFORE UPDATE ON public.seating_charts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: settings update_settings_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_settings_updated_at BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: shuls update_shuls_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_shuls_updated_at BEFORE UPDATE ON public.shuls FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: subscription_templates update_subscription_templates_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_subscription_templates_updated_at BEFORE UPDATE ON public.subscription_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: subscriptions update_subscriptions_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_subscriptions_updated_at BEFORE UPDATE ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: users update_users_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE OR REPLACE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: attachment_links attachment_links_attachment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.attachment_links
    ADD CONSTRAINT attachment_links_attachment_id_fkey FOREIGN KEY (attachment_id) REFERENCES public.attachments(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: attachments attachments_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.attachments
    ADD CONSTRAINT attachments_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: attachments attachments_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.attachments
    ADD CONSTRAINT attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.users(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: campaign_processors campaign_processors_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.campaign_processors
    ADD CONSTRAINT campaign_processors_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: campaign_processors campaign_processors_processor_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.campaign_processors
    ADD CONSTRAINT campaign_processors_processor_account_id_fkey FOREIGN KEY (processor_account_id) REFERENCES public.processor_accounts(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: campaigns campaigns_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: form_fields form_fields_form_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.form_fields
    ADD CONSTRAINT form_fields_form_id_fkey FOREIGN KEY (form_id) REFERENCES public.forms(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: forms forms_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.forms
    ADD CONSTRAINT forms_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoice_items invoice_items_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.invoice_items
    ADD CONSTRAINT invoice_items_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoice_items invoice_items_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.invoice_items
    ADD CONSTRAINT invoice_items_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoice_items invoice_items_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.invoice_items
    ADD CONSTRAINT invoice_items_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.items(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoices invoices_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoices invoices_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: items items_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: items items_default_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_default_campaign_id_fkey FOREIGN KEY (default_campaign_id) REFERENCES public.campaigns(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: items items_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbud_types kibbud_types_default_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbud_types
    ADD CONSTRAINT kibbud_types_default_campaign_id_fkey FOREIGN KEY (default_campaign_id) REFERENCES public.campaigns(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbud_types kibbud_types_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbud_types
    ADD CONSTRAINT kibbud_types_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.items(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbud_types kibbud_types_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbud_types
    ADD CONSTRAINT kibbud_types_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbudim kibbudim_bought_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbudim
    ADD CONSTRAINT kibbudim_bought_by_id_fkey FOREIGN KEY (bought_by_id) REFERENCES public.people(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbudim kibbudim_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbudim
    ADD CONSTRAINT kibbudim_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbudim kibbudim_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbudim
    ADD CONSTRAINT kibbudim_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.invoices(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbudim kibbudim_invoice_line_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbudim
    ADD CONSTRAINT kibbudim_invoice_line_item_id_fkey FOREIGN KEY (invoice_line_item_id) REFERENCES public.invoice_items(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbudim kibbudim_kibbud_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbudim
    ADD CONSTRAINT kibbudim_kibbud_type_id_fkey FOREIGN KEY (kibbud_type_id) REFERENCES public.kibbud_types(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbudim kibbudim_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbudim
    ADD CONSTRAINT kibbudim_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.people(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: kibbudim kibbudim_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.kibbudim
    ADD CONSTRAINT kibbudim_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: minyan_schedules minyan_schedules_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.minyan_schedules
    ADD CONSTRAINT minyan_schedules_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payment_applications payment_applications_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payment_applications
    ADD CONSTRAINT payment_applications_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payment_applications payment_applications_payment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payment_applications
    ADD CONSTRAINT payment_applications_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payment_methods payment_methods_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payment_methods payment_methods_processor_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_processor_account_id_fkey FOREIGN KEY (processor_account_id) REFERENCES public.processor_accounts(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payments payments_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payments payments_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payments payments_processor_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_processor_account_id_fkey FOREIGN KEY (processor_account_id) REFERENCES public.processor_accounts(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: payments payments_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: people people_parent_family_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.people
    ADD CONSTRAINT people_parent_family_id_fkey FOREIGN KEY (parent_family_id) REFERENCES public.people(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: people people_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.people
    ADD CONSTRAINT people_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: people people_spouse_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.people
    ADD CONSTRAINT people_spouse_id_fkey FOREIGN KEY (spouse_id) REFERENCES public.people(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: processor_accounts processor_accounts_processor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.processor_accounts
    ADD CONSTRAINT processor_accounts_processor_id_fkey FOREIGN KEY (processor_id) REFERENCES public.payment_processors(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: processor_accounts processor_accounts_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.processor_accounts
    ADD CONSTRAINT processor_accounts_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: seat_assignments seat_assignments_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.seat_assignments
    ADD CONSTRAINT seat_assignments_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: seat_assignments seat_assignments_seating_chart_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.seat_assignments
    ADD CONSTRAINT seat_assignments_seating_chart_id_fkey FOREIGN KEY (seating_chart_id) REFERENCES public.seating_charts(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: seating_charts seating_charts_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.seating_charts
    ADD CONSTRAINT seating_charts_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: settings settings_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscription_templates subscription_templates_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscription_templates
    ADD CONSTRAINT subscription_templates_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscriptions subscriptions_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscriptions subscriptions_payment_method_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_payment_method_id_fkey FOREIGN KEY (payment_method_id) REFERENCES public.payment_methods(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscriptions subscriptions_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscriptions subscriptions_processor_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_processor_account_id_fkey FOREIGN KEY (processor_account_id) REFERENCES public.processor_accounts(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscriptions subscriptions_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: subscriptions subscriptions_subscription_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_subscription_template_id_fkey FOREIGN KEY (subscription_template_id) REFERENCES public.subscription_templates(id);
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: tag_assignments tag_assignments_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.tag_assignments
    ADD CONSTRAINT tag_assignments_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: tags tags_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: user_roles user_roles_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: users users_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: users users_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: users users_shul_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $$ BEGIN
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_shul_id_fkey FOREIGN KEY (shul_id) REFERENCES public.shuls(id) ON DELETE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN SQLSTATE '42P16' THEN null;
    WHEN SQLSTATE '42P07' THEN null;
END $$;


--
-- Name: invoice_items Admins and accountants can manage invoice items; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins and accountants can manage invoice items" ON public.invoice_items;
CREATE POLICY "Admins and accountants can manage invoice items" ON public.invoice_items USING ((EXISTS ( SELECT 1
   FROM public.invoices
  WHERE ((invoices.id = invoice_items.invoice_id) AND public.user_in_shul(auth.uid(), invoices.shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'accountant'::public.app_role)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.invoices
  WHERE ((invoices.id = invoice_items.invoice_id) AND public.user_in_shul(auth.uid(), invoices.shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'accountant'::public.app_role))))));


--
-- Name: invoices Admins and accountants can manage invoices; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins and accountants can manage invoices" ON public.invoices;
CREATE POLICY "Admins and accountants can manage invoices" ON public.invoices USING ((public.user_in_shul(auth.uid(), shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'accountant'::public.app_role))));


--
-- Name: payment_applications Admins and accountants can manage payment applications; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins and accountants can manage payment applications" ON public.payment_applications;
CREATE POLICY "Admins and accountants can manage payment applications" ON public.payment_applications USING ((EXISTS ( SELECT 1
   FROM public.payments
  WHERE ((payments.id = payment_applications.payment_id) AND public.user_in_shul(auth.uid(), payments.shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'accountant'::public.app_role)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.payments
  WHERE ((payments.id = payment_applications.payment_id) AND public.user_in_shul(auth.uid(), payments.shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'accountant'::public.app_role))))));


--
-- Name: payments Admins and accountants can manage payments; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins and accountants can manage payments" ON public.payments;
CREATE POLICY "Admins and accountants can manage payments" ON public.payments USING ((public.user_in_shul(auth.uid(), shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'accountant'::public.app_role))));


--
-- Name: kibbud_types Admins and gabbaim can manage kibbud types; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins and gabbaim can manage kibbud types" ON public.kibbud_types;
CREATE POLICY "Admins and gabbaim can manage kibbud types" ON public.kibbud_types USING ((public.user_in_shul(auth.uid(), shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'gabbai'::public.app_role))));


--
-- Name: kibbudim Admins and gabbaim can manage kibbudim; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins and gabbaim can manage kibbudim" ON public.kibbudim;
CREATE POLICY "Admins and gabbaim can manage kibbudim" ON public.kibbudim USING ((public.user_in_shul(auth.uid(), shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'gabbai'::public.app_role))));


--
-- Name: people Admins and gabbaim can manage people; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins and gabbaim can manage people" ON public.people;
CREATE POLICY "Admins and gabbaim can manage people" ON public.people USING ((public.user_in_shul(auth.uid(), shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'gabbai'::public.app_role))));


--
-- Name: campaign_processors Admins can delete campaign processors; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can delete campaign processors" ON public.campaign_processors;
CREATE POLICY "Admins can delete campaign processors" ON public.campaign_processors FOR DELETE USING ((EXISTS ( SELECT 1
   FROM public.campaigns c
  WHERE ((c.id = campaign_processors.campaign_id) AND public.user_in_shul(auth.uid(), c.shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)))));


--
-- Name: form_fields Admins can delete form fields in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can delete form fields in their shul" ON public.form_fields;
CREATE POLICY "Admins can delete form fields in their shul" ON public.form_fields FOR DELETE USING ((form_id IN ( SELECT forms.id
   FROM public.forms
  WHERE (forms.shul_id IN ( SELECT users.shul_id
           FROM public.users
          WHERE (users.id = auth.uid()))))));


--
-- Name: forms Admins can delete forms in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can delete forms in their shul" ON public.forms;
CREATE POLICY "Admins can delete forms in their shul" ON public.forms FOR DELETE USING ((shul_id IN ( SELECT users.shul_id
   FROM public.users
  WHERE (users.id = auth.uid()))));


--
-- Name: campaign_processors Admins can insert campaign processors; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can insert campaign processors" ON public.campaign_processors;
CREATE POLICY "Admins can insert campaign processors" ON public.campaign_processors FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.campaigns c
  WHERE ((c.id = campaign_processors.campaign_id) AND public.user_in_shul(auth.uid(), c.shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)))));


--
-- Name: form_fields Admins can insert form fields in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can insert form fields in their shul" ON public.form_fields;
CREATE POLICY "Admins can insert form fields in their shul" ON public.form_fields FOR INSERT WITH CHECK ((form_id IN ( SELECT forms.id
   FROM public.forms
  WHERE (forms.shul_id IN ( SELECT users.shul_id
           FROM public.users
          WHERE (users.id = auth.uid()))))));


--
-- Name: forms Admins can insert forms in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can insert forms in their shul" ON public.forms;
CREATE POLICY "Admins can insert forms in their shul" ON public.forms FOR INSERT WITH CHECK ((shul_id IN ( SELECT users.shul_id
   FROM public.users
  WHERE (users.id = auth.uid()))));


--
-- Name: campaigns Admins can manage campaigns; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage campaigns" ON public.campaigns;
CREATE POLICY "Admins can manage campaigns" ON public.campaigns USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: items Admins can manage items; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage items" ON public.items;
CREATE POLICY "Admins can manage items" ON public.items USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: minyan_schedules Admins can manage minyan schedules; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage minyan schedules" ON public.minyan_schedules;
CREATE POLICY "Admins can manage minyan schedules" ON public.minyan_schedules USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role))) WITH CHECK ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: payment_methods Admins can manage payment methods; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage payment methods" ON public.payment_methods;
CREATE POLICY "Admins can manage payment methods" ON public.payment_methods USING ((EXISTS ( SELECT 1
   FROM public.people p
  WHERE ((p.id = payment_methods.person_id) AND public.user_in_shul(auth.uid(), p.shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'accountant'::public.app_role))))));


--
-- Name: processor_accounts Admins can manage processor accounts; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage processor accounts" ON public.processor_accounts;
CREATE POLICY "Admins can manage processor accounts" ON public.processor_accounts USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: user_roles Admins can manage roles in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage roles in their shul" ON public.user_roles;
CREATE POLICY "Admins can manage roles in their shul" ON public.user_roles USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: seat_assignments Admins can manage seat assignments in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage seat assignments in their shul" ON public.seat_assignments;
CREATE POLICY "Admins can manage seat assignments in their shul" ON public.seat_assignments USING ((seating_chart_id IN ( SELECT seating_charts.id
   FROM public.seating_charts
  WHERE ((seating_charts.shul_id IN ( SELECT users.shul_id
           FROM public.users
          WHERE (users.id = auth.uid()))) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'gabbai'::public.app_role))))));


--
-- Name: seating_charts Admins can manage seating charts in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage seating charts in their shul" ON public.seating_charts;
CREATE POLICY "Admins can manage seating charts in their shul" ON public.seating_charts USING (((shul_id IN ( SELECT users.shul_id
   FROM public.users
  WHERE (users.id = auth.uid()))) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'gabbai'::public.app_role))));


--
-- Name: settings Admins can manage settings; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage settings" ON public.settings;
CREATE POLICY "Admins can manage settings" ON public.settings USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: subscription_templates Admins can manage subscription templates; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage subscription templates" ON public.subscription_templates;
CREATE POLICY "Admins can manage subscription templates" ON public.subscription_templates USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: subscriptions Admins can manage subscriptions; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage subscriptions" ON public.subscriptions;
CREATE POLICY "Admins can manage subscriptions" ON public.subscriptions USING ((public.user_in_shul(auth.uid(), shul_id) AND (public.has_role(auth.uid(), 'shul_admin'::public.app_role) OR public.has_role(auth.uid(), 'accountant'::public.app_role))));


--
-- Name: tags Admins can manage tags; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage tags" ON public.tags;
CREATE POLICY "Admins can manage tags" ON public.tags USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: users Admins can manage users in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can manage users in their shul" ON public.users;
CREATE POLICY "Admins can manage users in their shul" ON public.users USING ((public.user_in_shul(auth.uid(), shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: campaign_processors Admins can update campaign processors; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can update campaign processors" ON public.campaign_processors;
CREATE POLICY "Admins can update campaign processors" ON public.campaign_processors FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM public.campaigns c
  WHERE ((c.id = campaign_processors.campaign_id) AND public.user_in_shul(auth.uid(), c.shul_id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)))));


--
-- Name: form_fields Admins can update form fields in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can update form fields in their shul" ON public.form_fields;
CREATE POLICY "Admins can update form fields in their shul" ON public.form_fields FOR UPDATE USING ((form_id IN ( SELECT forms.id
   FROM public.forms
  WHERE (forms.shul_id IN ( SELECT users.shul_id
           FROM public.users
          WHERE (users.id = auth.uid()))))));


--
-- Name: forms Admins can update forms in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Admins can update forms in their shul" ON public.forms;
CREATE POLICY "Admins can update forms in their shul" ON public.forms FOR UPDATE USING ((shul_id IN ( SELECT users.shul_id
   FROM public.users
  WHERE (users.id = auth.uid()))));


--
-- Name: processor_accounts Anon can view active processor accounts; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Anon can view active processor accounts" ON public.processor_accounts;
CREATE POLICY "Anon can view active processor accounts" ON public.processor_accounts FOR SELECT TO anon USING ((is_active = true));


--
-- Name: shuls Anon can view shuls by slug; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Anon can view shuls by slug" ON public.shuls;
CREATE POLICY "Anon can view shuls by slug" ON public.shuls FOR SELECT TO anon USING (true);


--
-- Name: campaigns Anyone can view active campaigns; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Anyone can view active campaigns" ON public.campaigns;
CREATE POLICY "Anyone can view active campaigns" ON public.campaigns FOR SELECT USING ((is_active = true));


--
-- Name: minyan_schedules Anyone can view active minyan schedules; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Anyone can view active minyan schedules" ON public.minyan_schedules;
CREATE POLICY "Anyone can view active minyan schedules" ON public.minyan_schedules FOR SELECT USING ((is_active = true));


--
-- Name: processor_accounts Anyone can view active processor accounts for payments; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Anyone can view active processor accounts for payments" ON public.processor_accounts;
CREATE POLICY "Anyone can view active processor accounts for payments" ON public.processor_accounts FOR SELECT USING ((is_active = true));


--
-- Name: payment_processors Anyone can view payment processors; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Anyone can view payment processors" ON public.payment_processors;
CREATE POLICY "Anyone can view payment processors" ON public.payment_processors FOR SELECT USING (true);


--
-- Name: shuls Anyone can view shuls by slug; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Anyone can view shuls by slug" ON public.shuls;
CREATE POLICY "Anyone can view shuls by slug" ON public.shuls FOR SELECT USING (true);


--
-- Name: campaign_processors Public can view campaign processors for payments; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Public can view campaign processors for payments" ON public.campaign_processors;
CREATE POLICY "Public can view campaign processors for payments" ON public.campaign_processors FOR SELECT TO anon USING (true);


--
-- Name: invoice_items Public can view invoice items; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Public can view invoice items" ON public.invoice_items;
CREATE POLICY "Public can view invoice items" ON public.invoice_items FOR SELECT TO anon USING (true);


--
-- Name: invoices Public can view invoices by id; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Public can view invoices by id" ON public.invoices;
CREATE POLICY "Public can view invoices by id" ON public.invoices FOR SELECT TO anon USING (true);


--
-- Name: payment_processors Public can view payment processor types; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Public can view payment processor types" ON public.payment_processors;
CREATE POLICY "Public can view payment processor types" ON public.payment_processors FOR SELECT TO anon USING (true);


--
-- Name: settings Public can view shul settings for payments; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Public can view shul settings for payments" ON public.settings;
CREATE POLICY "Public can view shul settings for payments" ON public.settings FOR SELECT TO anon USING (true);


--
-- Name: shuls Shul admins can update their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Shul admins can update their shul" ON public.shuls;
CREATE POLICY "Shul admins can update their shul" ON public.shuls FOR UPDATE TO authenticated USING ((public.user_in_shul(auth.uid(), id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role))) WITH CHECK ((public.user_in_shul(auth.uid(), id) AND public.has_role(auth.uid(), 'shul_admin'::public.app_role)));


--
-- Name: shuls Super admins can manage all shuls; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Super admins can manage all shuls" ON public.shuls;
CREATE POLICY "Super admins can manage all shuls" ON public.shuls USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: payment_processors Super admins can manage processors; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Super admins can manage processors" ON public.payment_processors;
CREATE POLICY "Super admins can manage processors" ON public.payment_processors USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: attachments Users can upload attachments; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can upload attachments" ON public.attachments;
CREATE POLICY "Users can upload attachments" ON public.attachments FOR INSERT WITH CHECK (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: attachment_links Users can view attachment links; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view attachment links" ON public.attachment_links;
CREATE POLICY "Users can view attachment links" ON public.attachment_links FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.attachments
  WHERE ((attachments.id = attachment_links.attachment_id) AND public.user_in_shul(auth.uid(), attachments.shul_id)))));


--
-- Name: attachments Users can view attachments in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view attachments in their shul" ON public.attachments;
CREATE POLICY "Users can view attachments in their shul" ON public.attachments FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: campaign_processors Users can view campaign processors; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view campaign processors" ON public.campaign_processors;
CREATE POLICY "Users can view campaign processors" ON public.campaign_processors FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.campaigns
  WHERE ((campaigns.id = campaign_processors.campaign_id) AND public.user_in_shul(auth.uid(), campaigns.shul_id)))));


--
-- Name: campaigns Users can view campaigns in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view campaigns in their shul" ON public.campaigns;
CREATE POLICY "Users can view campaigns in their shul" ON public.campaigns FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: form_fields Users can view form fields in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view form fields in their shul" ON public.form_fields;
CREATE POLICY "Users can view form fields in their shul" ON public.form_fields FOR SELECT USING ((form_id IN ( SELECT forms.id
   FROM public.forms
  WHERE (forms.shul_id IN ( SELECT users.shul_id
           FROM public.users
          WHERE (users.id = auth.uid()))))));


--
-- Name: forms Users can view forms in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view forms in their shul" ON public.forms;
CREATE POLICY "Users can view forms in their shul" ON public.forms FOR SELECT USING ((shul_id IN ( SELECT users.shul_id
   FROM public.users
  WHERE (users.id = auth.uid()))));


--
-- Name: invoice_items Users can view invoice items; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view invoice items" ON public.invoice_items;
CREATE POLICY "Users can view invoice items" ON public.invoice_items FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.invoices
  WHERE ((invoices.id = invoice_items.invoice_id) AND public.user_in_shul(auth.uid(), invoices.shul_id)))));


--
-- Name: invoices Users can view invoices in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view invoices in their shul" ON public.invoices;
CREATE POLICY "Users can view invoices in their shul" ON public.invoices FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: items Users can view items in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view items in their shul" ON public.items;
CREATE POLICY "Users can view items in their shul" ON public.items FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: kibbud_types Users can view kibbud types in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view kibbud types in their shul" ON public.kibbud_types;
CREATE POLICY "Users can view kibbud types in their shul" ON public.kibbud_types FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: kibbudim Users can view kibbudim in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view kibbudim in their shul" ON public.kibbudim;
CREATE POLICY "Users can view kibbudim in their shul" ON public.kibbudim FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: payment_applications Users can view payment applications; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view payment applications" ON public.payment_applications;
CREATE POLICY "Users can view payment applications" ON public.payment_applications FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.payments
  WHERE ((payments.id = payment_applications.payment_id) AND public.user_in_shul(auth.uid(), payments.shul_id)))));


--
-- Name: payment_methods Users can view payment methods in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view payment methods in their shul" ON public.payment_methods;
CREATE POLICY "Users can view payment methods in their shul" ON public.payment_methods FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.people p
  WHERE ((p.id = payment_methods.person_id) AND public.user_in_shul(auth.uid(), p.shul_id)))));


--
-- Name: payments Users can view payments in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view payments in their shul" ON public.payments;
CREATE POLICY "Users can view payments in their shul" ON public.payments FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: people Users can view people in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view people in their shul" ON public.people;
CREATE POLICY "Users can view people in their shul" ON public.people FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: processor_accounts Users can view processor accounts in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view processor accounts in their shul" ON public.processor_accounts;
CREATE POLICY "Users can view processor accounts in their shul" ON public.processor_accounts FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: user_roles Users can view roles in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view roles in their shul" ON public.user_roles;
CREATE POLICY "Users can view roles in their shul" ON public.user_roles FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: seat_assignments Users can view seat assignments in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view seat assignments in their shul" ON public.seat_assignments;
CREATE POLICY "Users can view seat assignments in their shul" ON public.seat_assignments FOR SELECT USING ((seating_chart_id IN ( SELECT seating_charts.id
   FROM public.seating_charts
  WHERE (seating_charts.shul_id IN ( SELECT users.shul_id
           FROM public.users
          WHERE (users.id = auth.uid()))))));


--
-- Name: seating_charts Users can view seating charts in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view seating charts in their shul" ON public.seating_charts;
CREATE POLICY "Users can view seating charts in their shul" ON public.seating_charts FOR SELECT USING ((shul_id IN ( SELECT users.shul_id
   FROM public.users
  WHERE (users.id = auth.uid()))));


--
-- Name: settings Users can view settings in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view settings in their shul" ON public.settings;
CREATE POLICY "Users can view settings in their shul" ON public.settings FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: subscription_templates Users can view subscription templates in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view subscription templates in their shul" ON public.subscription_templates;
CREATE POLICY "Users can view subscription templates in their shul" ON public.subscription_templates FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: subscriptions Users can view subscriptions in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view subscriptions in their shul" ON public.subscriptions;
CREATE POLICY "Users can view subscriptions in their shul" ON public.subscriptions FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: tag_assignments Users can view tag assignments in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view tag assignments in their shul" ON public.tag_assignments;
CREATE POLICY "Users can view tag assignments in their shul" ON public.tag_assignments FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.tags
  WHERE ((tags.id = tag_assignments.tag_id) AND public.user_in_shul(auth.uid(), tags.shul_id)))));


--
-- Name: tags Users can view tags in their shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view tags in their shul" ON public.tags;
CREATE POLICY "Users can view tags in their shul" ON public.tags FOR SELECT USING (public.user_in_shul(auth.uid(), shul_id));


--
-- Name: shuls Users can view their own shul; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view their own shul" ON public.shuls;
CREATE POLICY "Users can view their own shul" ON public.shuls FOR SELECT USING ((id = public.get_user_shul_id(auth.uid())));


--
-- Name: users Users can view their own user record; Type: POLICY; Schema: public; Owner: -
--

DROP POLICY IF EXISTS "Users can view their own user record" ON public.users;
CREATE POLICY "Users can view their own user record" ON public.users FOR SELECT USING ((id = auth.uid()));


--
-- Name: attachment_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.attachment_links ENABLE ROW LEVEL SECURITY;

--
-- Name: attachments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;

--
-- Name: campaign_processors; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.campaign_processors ENABLE ROW LEVEL SECURITY;

--
-- Name: campaigns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

--
-- Name: form_fields; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.form_fields ENABLE ROW LEVEL SECURITY;

--
-- Name: forms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;

--
-- Name: invoice_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

--
-- Name: invoices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

--
-- Name: items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;

--
-- Name: kibbud_types; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.kibbud_types ENABLE ROW LEVEL SECURITY;

--
-- Name: kibbudim; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.kibbudim ENABLE ROW LEVEL SECURITY;

--
-- Name: minyan_schedules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.minyan_schedules ENABLE ROW LEVEL SECURITY;

--
-- Name: payment_applications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payment_applications ENABLE ROW LEVEL SECURITY;

--
-- Name: payment_methods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

--
-- Name: payment_processors; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payment_processors ENABLE ROW LEVEL SECURITY;

--
-- Name: payments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

--
-- Name: people; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;

--
-- Name: processor_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.processor_accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: seat_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.seat_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: seating_charts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.seating_charts ENABLE ROW LEVEL SECURITY;

--
-- Name: settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

--
-- Name: shuls; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shuls ENABLE ROW LEVEL SECURITY;

--
-- Name: subscription_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscription_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: tags; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;

--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--




COMMIT;