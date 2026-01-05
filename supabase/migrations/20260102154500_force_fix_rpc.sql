-- Force replace get_processor_credentials to ensure fresh definition
-- This is a new file to ensure it runs
DROP FUNCTION IF EXISTS public.get_processor_credentials(uuid);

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
  v_jwt_role TEXT;
  v_auth_uid UUID;
BEGIN
  -- 1. Get processor account info
  SELECT shul_id, encrypted_credentials INTO v_shul_id, v_secret_name
  FROM processor_accounts
  WHERE id = p_processor_account_id;

  IF v_shul_id IS NULL THEN
     RAISE EXCEPTION 'Processor account not found for ID: %', p_processor_account_id;
  END IF;

  -- 2. Authorization Check
  -- Use auth.jwt() ->> 'role' which is the standard Supabase way to get the JWT role
  -- even inside SECURITY DEFINER functions.
  v_jwt_role := (auth.jwt() ->> 'role');
  v_auth_uid := auth.uid();

  IF v_jwt_role = 'service_role' THEN
      -- Allowed (Edge Function)
  ELSE
      -- Check user shul
      SELECT shul_id INTO v_user_shul_id
      FROM users
      WHERE id = v_auth_uid;

      IF v_user_shul_id IS NULL OR v_user_shul_id != v_shul_id THEN
         -- Detailed DEBUG error to prove this code is running
         RAISE EXCEPTION 'DEBUG_AUTH_FAILURE: Role: %, UID: %, UserShul: %, TargetShul: %', v_jwt_role, v_auth_uid, v_user_shul_id, v_shul_id;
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
