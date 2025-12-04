-- Fix encrypt_processor_credentials to handle existing keys (upsert behavior)
CREATE OR REPLACE FUNCTION public.encrypt_processor_credentials(p_processor_account_id uuid, p_credentials jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_key_id UUID;
  v_nonce TEXT;
  v_encrypted TEXT;
  v_key_name TEXT;
BEGIN
  v_key_name := 'processor_' || p_processor_account_id::TEXT;
  
  -- Try to get existing key first
  SELECT id INTO v_key_id
  FROM pgsodium.key
  WHERE name = v_key_name AND status = 'valid'
  LIMIT 1;
  
  -- If no key exists, create one
  IF v_key_id IS NULL THEN
    INSERT INTO pgsodium.key (name, status)
    VALUES (v_key_name, 'valid')
    RETURNING id INTO v_key_id;
  END IF;

  -- Generate nonce for encryption
  v_nonce := encode(pgsodium.crypto_aead_det_noncegen(), 'base64');
  
  -- Encrypt the credentials JSON
  v_encrypted := encode(
    pgsodium.crypto_aead_det_encrypt(
      p_credentials::TEXT::BYTEA,
      NULL,
      v_key_id::UUID,
      decode(v_nonce, 'base64')
    ),
    'base64'
  );

  -- Store encrypted data
  UPDATE processor_accounts
  SET 
    key_id = v_key_id,
    encrypted_credentials = v_encrypted,
    nonce = v_nonce
  WHERE id = p_processor_account_id;

  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Encryption error: %', SQLERRM;
    RETURN FALSE;
END;
$function$;