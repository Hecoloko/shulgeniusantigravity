CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
    v_shul_id UUID;
    v_shul_name TEXT;
    v_shul_slug TEXT;
    v_full_name TEXT;
BEGIN
    -- Extract and validate metadata
    v_shul_name := NEW.raw_user_meta_data->>'shul_name';
    v_full_name := NEW.raw_user_meta_data->>'full_name';
    
    -- Safety check: if no shul name, maybe it's invited user?
    IF v_shul_name IS NULL THEN
        RETURN NEW;
    END IF;

    v_shul_slug := LOWER(TRIM(REPLACE(v_shul_name, ' ', '-')));
    
    -- Check if shul exists by similar name
    SELECT id INTO v_shul_id
    FROM public.shuls
    WHERE slug = v_shul_slug
    LIMIT 1;
    
    -- If no shul exists, create one
    IF v_shul_id IS NULL THEN
        INSERT INTO public.shuls (name, slug)
        VALUES (v_shul_name, v_shul_slug)
        RETURNING id INTO v_shul_id;
    END IF;
    
    -- Create user record with conflict handling
    INSERT INTO public.users (id, person_id, shul_id, email, full_name)
    VALUES (
        NEW.id,
        NULL,
        v_shul_id,
        NEW.email,
        v_full_name
    )
    ON CONFLICT (id) DO NOTHING;
    
    -- Assign shul_admin role
    INSERT INTO public.user_roles (user_id, shul_id, role)
    VALUES (NEW.id, v_shul_id, 'shul_admin')
    ON CONFLICT DO NOTHING;
    
    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Failed to create shul/user records: %', SQLERRM;
END;
$$;
