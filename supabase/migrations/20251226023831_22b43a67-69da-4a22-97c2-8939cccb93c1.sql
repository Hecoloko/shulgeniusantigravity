-- Fix: Add authorization check to decrypt_processor_credentials function
-- This prevents cross-organization credential theft by ensuring the caller
-- belongs to the same shul as the processor account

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
  v_shul_id UUID;
BEGIN
  -- First, get the processor account details and verify authorization
  SELECT key_id, encrypted_credentials, shul_id
  INTO v_key_id, v_secret_name, v_shul_id
  FROM processor_accounts
  WHERE id = p_processor_account_id;

  IF v_key_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- SECURITY: Verify the calling user belongs to the same shul as the processor account
  -- This check is ONLY enforced for authenticated users (not service role calls from edge functions)
  IF auth.uid() IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
      AND u.shul_id = v_shul_id
    ) THEN
      RAISE EXCEPTION 'Unauthorized: User does not belong to this organization';
    END IF;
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