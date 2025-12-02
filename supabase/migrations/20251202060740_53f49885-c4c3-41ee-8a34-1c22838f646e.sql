-- Add legacy tracking fields to people table
ALTER TABLE public.people 
ADD COLUMN IF NOT EXISTS legacy_id text,
ADD COLUMN IF NOT EXISTS legacy_name text,
ADD COLUMN IF NOT EXISTS title text,
ADD COLUMN IF NOT EXISTS spouse_title text,
ADD COLUMN IF NOT EXISTS spouse_first_name text,
ADD COLUMN IF NOT EXISTS spouse_last_name text,
ADD COLUMN IF NOT EXISTS cell text,
ADD COLUMN IF NOT EXISTS company text,
ADD COLUMN IF NOT EXISTS sms_enabled boolean,
ADD COLUMN IF NOT EXISTS gender text,
ADD COLUMN IF NOT EXISTS street_address text,
ADD COLUMN IF NOT EXISTS address_line_2 text,
ADD COLUMN IF NOT EXISTS hebrew_last_name text,
ADD COLUMN IF NOT EXISTS kohen_levi_yisroel text,
ADD COLUMN IF NOT EXISTS tags_raw text,
ADD COLUMN IF NOT EXISTS subscriptions_raw text,
ADD COLUMN IF NOT EXISTS last_donation numeric(10,2),
ADD COLUMN IF NOT EXISTS last_donation_date date,
ADD COLUMN IF NOT EXISTS last_login timestamptz;

CREATE INDEX IF NOT EXISTS idx_people_legacy_id ON public.people(legacy_id);

-- Add legacy tracking to campaigns
ALTER TABLE public.campaigns 
ADD COLUMN IF NOT EXISTS legacy_name text;

-- Enhance items table with legacy fields
ALTER TABLE public.items 
ADD COLUMN IF NOT EXISTS legacy_name text,
ADD COLUMN IF NOT EXISTS hebrew_description text,
ADD COLUMN IF NOT EXISTS default_campaign_id uuid REFERENCES public.campaigns(id),
ADD COLUMN IF NOT EXISTS is_kibbud boolean DEFAULT false;

-- Create kibbud_types table
CREATE TABLE IF NOT EXISTS public.kibbud_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shul_id uuid NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
  name text NOT NULL,
  item_id uuid REFERENCES public.items(id),
  default_campaign_id uuid REFERENCES public.campaigns(id),
  default_price numeric(10,2),
  kibbud_tag text,
  created_at timestamptz DEFAULT now(),
  UNIQUE(shul_id, name)
);

ALTER TABLE public.kibbud_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view kibbud types in their shul"
  ON public.kibbud_types FOR SELECT
  USING (user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins and gabbaim can manage kibbud types"
  ON public.kibbud_types FOR ALL
  USING (
    user_in_shul(auth.uid(), shul_id) AND 
    (has_role(auth.uid(), 'shul_admin'::app_role) OR has_role(auth.uid(), 'gabbai'::app_role))
  );

-- Create subscription_templates table (rename from items where item_type='subscription')
CREATE TABLE IF NOT EXISTS public.subscription_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shul_id uuid NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
  name text NOT NULL,
  price numeric(10,2),
  recurring_period text,
  active boolean DEFAULT true,
  auto_renew boolean DEFAULT false,
  is_default boolean DEFAULT false,
  "group" text,
  description text,
  hidden boolean DEFAULT false,
  sort_order int,
  legacy_name text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.subscription_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view subscription templates in their shul"
  ON public.subscription_templates FOR SELECT
  USING (user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins can manage subscription templates"
  ON public.subscription_templates FOR ALL
  USING (
    user_in_shul(auth.uid(), shul_id) AND 
    has_role(auth.uid(), 'shul_admin'::app_role)
  );

-- Add legacy fields to invoices
ALTER TABLE public.invoices 
ADD COLUMN IF NOT EXISTS legacy_invoice_number text,
ADD COLUMN IF NOT EXISTS legacy_name text,
ADD COLUMN IF NOT EXISTS legacy_first_name text,
ADD COLUMN IF NOT EXISTS legacy_last_name text,
ADD COLUMN IF NOT EXISTS legacy_email text,
ADD COLUMN IF NOT EXISTS legacy_phone text,
ADD COLUMN IF NOT EXISTS legacy_cell text,
ADD COLUMN IF NOT EXISTS legacy_campaign text,
ADD COLUMN IF NOT EXISTS legacy_tags text,
ADD COLUMN IF NOT EXISTS paid boolean;

-- Enhance invoice_items with legacy tracking
ALTER TABLE public.invoice_items 
ADD COLUMN IF NOT EXISTS legacy_item_name text,
ADD COLUMN IF NOT EXISTS parsha_chodesh text,
ADD COLUMN IF NOT EXISTS event_date date,
ADD COLUMN IF NOT EXISTS legacy_name text,
ADD COLUMN IF NOT EXISTS legacy_first_name text,
ADD COLUMN IF NOT EXISTS legacy_last_name text,
ADD COLUMN IF NOT EXISTS legacy_phone text,
ADD COLUMN IF NOT EXISTS legacy_mobile text,
ADD COLUMN IF NOT EXISTS legacy_for_invoice text,
ADD COLUMN IF NOT EXISTS legacy_campaign text,
ADD COLUMN IF NOT EXISTS notes text,
ADD COLUMN IF NOT EXISTS legacy_tags text,
ADD COLUMN IF NOT EXISTS line_total numeric(10,2);

-- Add legacy tracking to payments
ALTER TABLE public.payments 
ADD COLUMN IF NOT EXISTS legacy_payment_id text,
ADD COLUMN IF NOT EXISTS type text,
ADD COLUMN IF NOT EXISTS legacy_name text,
ADD COLUMN IF NOT EXISTS legacy_phone text,
ADD COLUMN IF NOT EXISTS legacy_mobile text,
ADD COLUMN IF NOT EXISTS legacy_email text,
ADD COLUMN IF NOT EXISTS legacy_for_invoice text,
ADD COLUMN IF NOT EXISTS legacy_subscription text,
ADD COLUMN IF NOT EXISTS legacy_campaigns text,
ADD COLUMN IF NOT EXISTS legacy_tags text,
ADD COLUMN IF NOT EXISTS sent_to_quickbooks boolean,
ADD COLUMN IF NOT EXISTS convenience_fee numeric(10,2),
ADD COLUMN IF NOT EXISTS person_notes text,
ADD COLUMN IF NOT EXISTS legacy_processor_account text,
ADD COLUMN IF NOT EXISTS payment_identifier text;

CREATE INDEX IF NOT EXISTS idx_payments_legacy_id ON public.payments(legacy_payment_id);

-- Enhance subscriptions table with legacy tracking (person subscriptions, not templates)
ALTER TABLE public.subscriptions 
ADD COLUMN IF NOT EXISTS legacy_subscription_id text,
ADD COLUMN IF NOT EXISTS legacy_person_id text,
ADD COLUMN IF NOT EXISTS legacy_name text,
ADD COLUMN IF NOT EXISTS legacy_first_name text,
ADD COLUMN IF NOT EXISTS legacy_last_name text,
ADD COLUMN IF NOT EXISTS legacy_email text,
ADD COLUMN IF NOT EXISTS type text,
ADD COLUMN IF NOT EXISTS installments_paid int,
ADD COLUMN IF NOT EXISTS number_of_installments int,
ADD COLUMN IF NOT EXISTS legacy_campaign text,
ADD COLUMN IF NOT EXISTS legacy_tags text,
ADD COLUMN IF NOT EXISTS convenience_fee numeric(10,2),
ADD COLUMN IF NOT EXISTS total_amount numeric(10,2),
ADD COLUMN IF NOT EXISTS created_updated_on timestamptz,
ADD COLUMN IF NOT EXISTS legacy_phone text,
ADD COLUMN IF NOT EXISTS legacy_mobile text,
ADD COLUMN IF NOT EXISTS legacy_processor_account text,
ADD COLUMN IF NOT EXISTS subscription_template_id uuid REFERENCES public.subscription_templates(id);

CREATE INDEX IF NOT EXISTS idx_subscriptions_legacy_id ON public.subscriptions(legacy_subscription_id);

-- Create kibbudim table (honors/aliyot tracking)
CREATE TABLE IF NOT EXISTS public.kibbudim (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shul_id uuid NOT NULL REFERENCES public.shuls(id) ON DELETE CASCADE,
  legacy_member text,
  legacy_kibbud text,
  parsha_chodesh text,
  year int,
  event_date date,
  mi_sheberach text,
  legacy_bought_by text,
  price numeric(10,2),
  reason text,
  kibbud_tag text,
  member_id uuid REFERENCES public.people(id),
  bought_by_id uuid REFERENCES public.people(id),
  kibbud_type_id uuid REFERENCES public.kibbud_types(id),
  campaign_id uuid REFERENCES public.campaigns(id),
  invoice_id uuid REFERENCES public.invoices(id),
  invoice_line_item_id uuid REFERENCES public.invoice_items(id),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kibbudim_member ON public.kibbudim(member_id);
CREATE INDEX IF NOT EXISTS idx_kibbudim_type ON public.kibbudim(kibbud_type_id);

ALTER TABLE public.kibbudim ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view kibbudim in their shul"
  ON public.kibbudim FOR SELECT
  USING (user_in_shul(auth.uid(), shul_id));

CREATE POLICY "Admins and gabbaim can manage kibbudim"
  ON public.kibbudim FOR ALL
  USING (
    user_in_shul(auth.uid(), shul_id) AND 
    (has_role(auth.uid(), 'shul_admin'::app_role) OR has_role(auth.uid(), 'gabbai'::app_role))
  );

-- Update trigger for subscription_templates
CREATE TRIGGER update_subscription_templates_updated_at
  BEFORE UPDATE ON public.subscription_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();