CREATE OR REPLACE FUNCTION public.get_processor_credentials(p_processor_account_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_secret_name TEXT;
  v_decrypted_secret TEXT;
  v_shul_id UUID;
  v_user_shul_id UUID;
  v_role TEXT;
BEGIN
  -- 1. Get processor account info
  SELECT shul_id, encrypted_credentials INTO v_shul_id, v_secret_name
  FROM processor_accounts
  WHERE id = p_processor_account_id;

  IF v_shul_id IS NULL THEN
     RAISE EXCEPTION 'Processor account not found';
  END IF;

  -- 2. Authorization Check
  -- Get current role
  v_role := NULL;
  BEGIN
    SELECT current_setting('request.jwt.claim.role', true) INTO v_role;
  EXCEPTION WHEN OTHERS THEN
    v_role := current_user;
  END;
  
  -- If service role or postgres (admin), allow
  -- Also check if current_user is service_role just in case
  IF v_role = 'service_role' OR current_user = 'service_role' OR current_user = 'postgres' THEN
      -- Allowed
  ELSE
      -- Check user shul
      SELECT shul_id INTO v_user_shul_id
      FROM users
      WHERE id = auth.uid();

      IF v_user_shul_id IS NULL OR v_user_shul_id != v_shul_id THEN
         RAISE EXCEPTION 'Unauthorized: Role=%, UID=%, UserShul=%, TargetShul=%', v_role, auth.uid(), v_user_shul_id, v_shul_id;
      END IF;
  END IF;

  -- 3. Retrieve from Vault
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
