CREATE OR REPLACE FUNCTION public.encrypt_processor_credentials(p_processor_account_id uuid, p_credentials jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_secret_id UUID;
  v_secret_name TEXT;
  v_existing_secret_id UUID;
  v_shul_id UUID;
  v_user_shul_id UUID;
BEGIN
  -- 1. Security Check: Verify user belongs to same shul as processor account
  -- Get processor account shul_id
  SELECT shul_id INTO v_shul_id
  FROM processor_accounts
  WHERE id = p_processor_account_id;

  IF v_shul_id IS NULL THEN
     RAISE EXCEPTION 'Processor account not found';
  END IF;

  -- Get checking user shul_id (using implicit auth.uid())
  SELECT shul_id INTO v_user_shul_id
  FROM users
  WHERE id = auth.uid();

  IF v_user_shul_id IS NULL OR v_user_shul_id != v_shul_id THEN
     RAISE EXCEPTION 'Unauthorized: User does not belong to the organization owning this processor account';
  END IF;

  -- 2. Proceed with Encryption Logic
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
$function$;
