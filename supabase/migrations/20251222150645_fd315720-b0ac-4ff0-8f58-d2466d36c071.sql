-- Drop and recreate the handle_new_user function with proper atomic shul creation
-- This ensures shul is created BEFORE user, and fails if shul creation fails

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_shul_id UUID;
    v_shul_slug TEXT;
    v_shul_name TEXT;
BEGIN
    -- Extract shul info from metadata
    v_shul_name := TRIM(NEW.raw_user_meta_data->>'shul_name');
    
    -- Validate shul name is provided
    IF v_shul_name IS NULL OR v_shul_name = '' THEN
        RAISE EXCEPTION 'Shul name is required for signup';
    END IF;
    
    -- Generate slug from shul name
    v_shul_slug := LOWER(TRIM(REGEXP_REPLACE(v_shul_name, '[^a-zA-Z0-9]+', '-', 'g')));
    v_shul_slug := TRIM(BOTH '-' FROM v_shul_slug);
    
    -- Validate slug is not empty after sanitization
    IF v_shul_slug IS NULL OR v_shul_slug = '' THEN
        RAISE EXCEPTION 'Invalid shul name - must contain alphanumeric characters';
    END IF;
    
    -- Check if shul with this slug already exists
    SELECT id INTO v_shul_id
    FROM public.shuls
    WHERE slug = v_shul_slug
    LIMIT 1;
    
    -- If shul exists, this is a problem - slug collision or trying to join existing shul
    -- For self-serve signup, each signup should create a NEW shul
    IF v_shul_id IS NOT NULL THEN
        RAISE EXCEPTION 'A shul with this name already exists. Please use a different name or contact the shul administrator to be added.';
    END IF;
    
    -- Create the shul FIRST - this is atomic, if it fails the user won't be created
    INSERT INTO public.shuls (name, slug)
    VALUES (v_shul_name, v_shul_slug)
    RETURNING id INTO v_shul_id;
    
    -- Verify shul was created
    IF v_shul_id IS NULL THEN
        RAISE EXCEPTION 'Failed to create shul record';
    END IF;
    
    -- Create user record linked to the shul
    INSERT INTO public.users (id, person_id, shul_id, email, full_name)
    VALUES (
        NEW.id,
        NULL,
        v_shul_id,
        NEW.email,
        NEW.raw_user_meta_data->>'full_name'
    );
    
    -- Assign shul_admin role
    INSERT INTO public.user_roles (user_id, shul_id, role)
    VALUES (NEW.id, v_shul_id, 'shul_admin');
    
    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        -- Re-raise the exception to block the signup
        RAISE EXCEPTION 'Signup failed: %', SQLERRM;
END;
$$;