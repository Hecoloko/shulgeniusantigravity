-- Enable pgsodium extension for encryption (already enabled in Supabase)
-- Add encrypted columns to processor_accounts table

-- Add new columns for encrypted storage
ALTER TABLE processor_accounts 
ADD COLUMN IF NOT EXISTS key_id UUID,
ADD COLUMN IF NOT EXISTS encrypted_credentials TEXT,
ADD COLUMN IF NOT EXISTS nonce TEXT;

-- Create a secure function to encrypt processor credentials
CREATE OR REPLACE FUNCTION encrypt_processor_credentials(
  p_processor_account_id UUID,
  p_credentials JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key_id UUID;
  v_nonce TEXT;
  v_encrypted TEXT;
BEGIN
  -- Generate a unique encryption key for this credential
  INSERT INTO pgsodium.key (name, status)
  VALUES (
    'processor_' || p_processor_account_id::TEXT,
    'valid'
  )
  RETURNING id INTO v_key_id;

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
$$;

-- Create a secure function to decrypt processor credentials (for edge functions only)
CREATE OR REPLACE FUNCTION decrypt_processor_credentials(
  p_processor_account_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key_id UUID;
  v_nonce TEXT;
  v_encrypted TEXT;
  v_decrypted TEXT;
BEGIN
  -- Get encrypted data
  SELECT key_id, encrypted_credentials, nonce
  INTO v_key_id, v_encrypted, v_nonce
  FROM processor_accounts
  WHERE id = p_processor_account_id;

  IF v_key_id IS NULL OR v_encrypted IS NULL THEN
    RETURN NULL;
  END IF;

  -- Decrypt the credentials
  v_decrypted := convert_from(
    pgsodium.crypto_aead_det_decrypt(
      decode(v_encrypted, 'base64'),
      NULL,
      v_key_id::UUID,
      decode(v_nonce, 'base64')
    ),
    'UTF8'
  );

  RETURN v_decrypted::JSONB;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Decryption error: %', SQLERRM;
    RETURN NULL;
END;
$$;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_processor_accounts_key_id ON processor_accounts(key_id);

COMMENT ON COLUMN processor_accounts.encrypted_credentials IS 'Encrypted JSON containing processor-specific API keys and tokens';
COMMENT ON COLUMN processor_accounts.key_id IS 'Reference to pgsodium encryption key';
COMMENT ON COLUMN processor_accounts.nonce IS 'Nonce used for deterministic encryption';