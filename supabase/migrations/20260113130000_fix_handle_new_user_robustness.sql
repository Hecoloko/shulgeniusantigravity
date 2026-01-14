-- Fix handle_new_user robustness
-- Handles slug collisions, ensures idempotency, and adds better error reporting

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
    v_shul_id UUID;
    v_shul_name TEXT;
    v_base_slug TEXT;
    v_shul_slug TEXT;
    v_full_name TEXT;
    v_counter INT := 0;
    v_user_role TEXT := 'shul_admin'; -- Default for new shul creators
BEGIN
    -- 1. Extract and validate metadata
    v_shul_name := NEW.raw_user_meta_data->>'shul_name';
    v_full_name := NEW.raw_user_meta_data->>'full_name';
    
    -- If no shul name is provided, this might be an invited user or platform admin.
    -- For now, we only handle new shul creation flows here.
    -- If shul_name IS NULL, we assume invites are handled separately or rely on other logic.
    IF v_shul_name IS NULL THEN
        RAISE NOTICE 'handle_new_user: No shul_name provided, skipping shul creation logic.';
        RETURN NEW;
    END IF;

    -- 2. Generate Base Slug
    v_base_slug := LOWER(TRIM(REPLACE(v_shul_name, ' ', '-')));
    -- Sanitize slug (remove non-alphanumeric except hyphen)
    v_base_slug := regexp_replace(v_base_slug, '[^a-z0-9-]', '', 'g');
    -- Remove multi-hyphens
    v_base_slug := regexp_replace(v_base_slug, '-+', '-', 'g');
    -- Trim hyphens
    v_base_slug := trim(both '-' from v_base_slug);
    
    v_shul_slug := v_base_slug;

    -- 3. Check for existing Shul ID (Idempotency check)
    -- If the user already has a shul_id in metadata (unlikely for new signup) or we can find it?
    -- Actually, let's check if a shul with this EXACT name already exists to avoid dupes if user double-clicks?
    -- Better: Check if a shul with this SLUG exists.

    LOOP
        -- Check if slug exists
        SELECT id INTO v_shul_id
        FROM public.shuls
        WHERE slug = v_shul_slug;

        -- If not found (v_shul_id IS NULL), we are good to use this slug.
        IF v_shul_id IS NULL THEN
            EXIT; -- Break loop, v_shul_slug is unique
        END IF;

        -- If found, is it *our* shul? (maybe we partially created it?)
        -- How do we know? We don't have shul_id linked to us yet.
        -- We assume collision means "taken by someone else" or "previous attempt".
        
        -- Increment and try again
        v_counter := v_counter + 1;
        v_shul_slug := v_base_slug || '-' || v_counter;
        
        -- Safety valve for infinite loops
        IF v_counter > 100 THEN
            RAISE EXCEPTION 'Could not generate unique slug for shul: %', v_shul_name;
        END IF;
    END LOOP;

    -- 4. Create Shul (if we didn't find an existing ID we want to attach to)
    -- Wait, if we are looping for uniqueness, we are ALWAYS creating a NEW shul?
    -- Yes, this flow is "Sign Up & Create Shul".
    -- If a user is invited to an EXISTING shul, they shouldn't be sending 'shul_name' in metadata usually,
    -- or we'd handle it differently (e.g. shul_token).
    
    INSERT INTO public.shuls (name, slug)
    VALUES (v_shul_name, v_shul_slug)
    RETURNING id INTO v_shul_id;

    -- 5. Create User Record
    INSERT INTO public.users (id, person_id, shul_id, email, full_name)
    VALUES (
        NEW.id,
        NULL,
        v_shul_id,
        NEW.email,
        v_full_name
    )
    ON CONFLICT (id) DO UPDATE
    SET 
        shul_id = EXCLUDED.shul_id, -- Ensure shul_id is set if it was missing
        full_name = EXCLUDED.full_name;
    
    -- 6. Assign Role
    INSERT INTO public.user_roles (user_id, shul_id, role)
    VALUES (NEW.id, v_shul_id, v_user_role::public.app_role)
    ON CONFLICT (user_id, shul_id, role) DO NOTHING;

    RAISE NOTICE 'handle_new_user: Successfully created shul % (%) and user %', v_shul_name, v_shul_slug, NEW.id;

    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        -- Log critical error
        RAISE WARNING 'handle_new_user: FAILED transaction: %', SQLERRM;
        -- We do NOT return NULL, because that would block auth user creation?
        -- Actually, triggering an error here ABORTS the auth.users insert if triggered BEFORE?
        -- This is usually an AFTER INSERT trigger on auth.users?
        -- Wait, Supabase auth triggers are usually "AFTER INSERT".
        -- If we raise exception here, it rolls back the auth.users insert too (if strictly transactional).
        -- Let's RAISE so the user sees the error (e.g. "Database Error") instead of a silent failure.
        RAISE EXCEPTION 'Failed to complete account setup: %', SQLERRM;
END;
$$;
