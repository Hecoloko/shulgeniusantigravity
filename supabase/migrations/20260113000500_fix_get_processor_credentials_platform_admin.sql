-- Fix get_processor_credentials to allow Platform Admin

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
  v_has_platform_admin BOOLEAN;
BEGIN
  -- 1. Get processor account info
  SELECT shul_id, encrypted_credentials INTO v_shul_id, v_secret_name
  FROM processor_accounts
  WHERE id = p_processor_account_id;

  IF v_shul_id IS NULL THEN
     RAISE EXCEPTION 'Processor account not found';
  END IF;

  -- 2. Authorization Check
  -- Get current role/user checks
  v_role := NULL;
  BEGIN
    SELECT current_setting('request.jwt.claim.role', true) INTO v_role;
  EXCEPTION WHEN OTHERS THEN
    v_role := current_user;
  END;
  
  -- Check if user is platform_admin
  v_has_platform_admin := FALSE;
  IF public.has_role(auth.uid(), 'platform_admin') THEN
    v_has_platform_admin := TRUE;
  END IF;
  
  -- If service role or postgres (admin) or platform_admin, allow
  IF v_role = 'service_role' OR current_user = 'service_role' OR current_user = 'postgres' OR v_has_platform_admin THEN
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
