-- Drop old encryption functions that used pgsodium
DROP FUNCTION IF EXISTS public.encrypt_processor_credentials(uuid, jsonb);
DROP FUNCTION IF EXISTS public.decrypt_processor_credentials(uuid);

-- Create new encryption function using Supabase Vault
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
$function$;

-- Create new decryption function using Supabase Vault
CREATE OR REPLACE FUNCTION public.decrypt_processor_credentials(p_processor_account_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;