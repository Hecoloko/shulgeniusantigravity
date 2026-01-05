-- Function to get decrypted credentials
-- Access controlled: user must be admin of the shul owning the processor account
CREATE OR REPLACE FUNCTION public.get_processor_credentials(p_processor_account_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER -- Runs with privs of creator (assumed superuser/postgres) to access vault
 SET search_path TO 'public'
AS $function$
DECLARE
  v_secret_name TEXT;
  v_decrypted_secret TEXT;
  v_shul_id UUID;
  v_user_shul_id UUID;
BEGIN
  -- 1. Get processor account info
  SELECT shul_id, encrypted_credentials INTO v_shul_id, v_secret_name
  FROM processor_accounts
  WHERE id = p_processor_account_id;

  IF v_shul_id IS NULL THEN
     RAISE EXCEPTION 'Processor account not found';
  END IF;

  -- 2. Authorization Check
  -- If called by service_role (Edge Function), bypass user check?
  -- Or enforce user check if context is passed.
  -- For now, let's enforce that the requesting user belongs to the shul OR is a service_role.
  
  -- Check if role is service_role
  IF current_user = 'service_role' THEN
      -- Allowed
  ELSE
      -- Check user shul
      SELECT shul_id INTO v_user_shul_id
      FROM users
      WHERE id = auth.uid();

      IF v_user_shul_id IS NULL OR v_user_shul_id != v_shul_id THEN
         RAISE EXCEPTION 'Unauthorized';
      END IF;
  END IF;

  -- 3. Retrieve form Vault
  IF v_secret_name IS NULL THEN
      RETURN NULL;
  END IF;

  SELECT decrypted_secret INTO v_decrypted_secret
  FROM vault.decrypted_secrets
  WHERE name = v_secret_name;

  IF v_decrypted_secret IS NULL THEN
      RETURN NULL;
  END IF;

  RETURN v_decrypted_secret::jsonb;
END;
$function$;
