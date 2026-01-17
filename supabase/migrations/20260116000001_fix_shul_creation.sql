-- Migration: Fix shul creation error and ensure robust user signup
-- 1. Make users.shul_id nullable (Critical for multi-tenant)
ALTER TABLE public.users ALTER COLUMN shul_id DROP NOT NULL;

-- 2. Update trigger to remove valid columns only involved
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
    v_shul_name text;
    v_full_name text;
    v_new_shul_id uuid;
    v_shul_slug text;
BEGIN
    -- Extract metadata
    v_shul_name := new.raw_user_meta_data ->> 'shul_name';
    v_full_name := new.raw_user_meta_data ->> 'full_name';
    
    -- 1. ALWAYS create the public.users record
    INSERT INTO public.users (id, email, full_name)
    VALUES (new.id, new.email, v_full_name);

    -- 2. If shul_name IS provided, create Shul
    IF v_shul_name IS NOT NULL THEN
        
        -- Generate Slug
        v_shul_slug := LOWER(TRIM(REPLACE(v_shul_name, ' ', '-')));
        
        -- Create the new Shul (removed created_by as it doesn't exist)
        INSERT INTO public.shuls (name, slug)
        VALUES (v_shul_name, v_shul_slug)
        RETURNING id INTO v_new_shul_id;

        -- Assign admin role
        INSERT INTO public.user_roles (user_id, shul_id, role)
        VALUES (new.id, v_new_shul_id, 'shul_admin');

        -- UPDATE USER for LEGACY COMPATIBILITY
        UPDATE public.users SET shul_id = v_new_shul_id WHERE id = new.id;

    END IF;

    RETURN NEW;
END;
$$;
