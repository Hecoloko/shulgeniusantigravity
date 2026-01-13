-- Migration to allow public access to invoice details via token
-- Created: 2026-01-05 19:00:00

CREATE OR REPLACE FUNCTION get_public_invoice(token uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice invoices;
  v_shul_id uuid;
  v_campaign_id uuid;
  v_result json;
  v_processor_account_id uuid;
  v_processor_data json;
  v_person_name text;
BEGIN
  -- 1. Get Invoice
  SELECT * INTO v_invoice FROM invoices WHERE payment_token = token AND status NOT IN ('void', 'draft');
  
  IF v_invoice IS NULL THEN
    RETURN NULL;
  END IF;

  v_shul_id := v_invoice.shul_id;
  v_campaign_id := v_invoice.campaign_id;

  -- Get person name for display if needed (e.g. "Invoice for John Doe")
  SELECT (first_name || ' ' || last_name) INTO v_person_name 
  FROM people 
  WHERE id = v_invoice.person_id;

  -- 2. Determine Processor
  -- Try campaign specific first
  IF v_campaign_id IS NOT NULL THEN
    SELECT processor_account_id INTO v_processor_account_id
    FROM campaign_processors
    WHERE campaign_id = v_campaign_id
    ORDER BY is_primary DESC, created_at DESC
    LIMIT 1;
  END IF;

  -- Fallback to any active shul processor
  IF v_processor_account_id IS NULL THEN
    SELECT id INTO v_processor_account_id
    FROM processor_accounts
    WHERE shul_id = v_shul_id AND is_active = true
    LIMIT 1;
  END IF;

  -- Fetch processor public details
  IF v_processor_account_id IS NOT NULL THEN
      SELECT json_build_object(
        'id', pa.id,
        'account_name', pa.account_name,
        'settings', pa.settings, -- Assuming this contains only public keys or safe config
        'type', pp.processor_type
      ) INTO v_processor_data
      FROM processor_accounts pa
      JOIN payment_processors pp ON pa.processor_id = pp.id
      WHERE pa.id = v_processor_account_id;
  END IF;

  -- 3. Build Result
  SELECT json_build_object(
    'invoice', v_invoice,
    'shul', (SELECT json_build_object('name', name, 'slug', slug, 'id', id, 'logo_url', logo_url) FROM shuls WHERE id = v_shul_id),
    'person_name', v_person_name,
    'items', (SELECT json_agg(li) FROM line_items li WHERE invoice_id = v_invoice.id),
    'processor', v_processor_data,
    'campaign', (
        CASE WHEN v_campaign_id IS NOT NULL THEN 
            (SELECT json_build_object('name', name) FROM campaigns WHERE id = v_campaign_id)
        ELSE NULL END
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_public_invoice(uuid) TO anon, authenticated;
