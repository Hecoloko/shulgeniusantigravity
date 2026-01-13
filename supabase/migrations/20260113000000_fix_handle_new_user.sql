CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_shul_id UUID;
    v_shul_name TEXT;
    v_shul_slug TEXT;
    v_full_name TEXT;
    v_meta_shul_id TEXT;
    v_person_id UUID;
    v_role TEXT;
BEGIN
    -- Extract metadata
    v_shul_name := NEW.raw_user_meta_data->>'shul_name';
    v_full_name := NEW.raw_user_meta_data->>'full_name';
    v_meta_shul_id := NEW.raw_user_meta_data->>'shul_id';
    v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'member');

    -- CASE 1: Joining an EXISTING Shul (shul_id present in metadata)
    IF v_meta_shul_id IS NOT NULL THEN
        BEGIN
            v_shul_id := v_meta_shul_id::UUID;
        EXCEPTION WHEN OTHERS THEN
            v_shul_id := NULL;
        END;
    END IF;

    -- CASE 2: Creating a NEW Shul (if no ID but has name)
    IF v_shul_id IS NULL AND v_shul_name IS NOT NULL THEN
        v_shul_slug := LOWER(TRIM(REPLACE(v_shul_name, ' ', '-')));
        
        -- Check if shul exists by slug
        SELECT id INTO v_shul_id FROM public.shuls WHERE slug = v_shul_slug LIMIT 1;
        
        -- Create if not exists
        IF v_shul_id IS NULL THEN
            INSERT INTO public.shuls (name, slug)
            VALUES (v_shul_name, v_shul_slug)
            RETURNING id INTO v_shul_id;
        END IF;
        
        -- Creator becomes Admin
        v_role := 'shul_admin';
    END IF;

    -- If we established a shul_id, create the user profile
    IF v_shul_id IS NOT NULL THEN
        -- Try to find existing person record by email
        SELECT id INTO v_person_id 
        FROM public.people 
        WHERE shul_id = v_shul_id 
        AND email ILIKE NEW.email 
        LIMIT 1;

        -- Create User Profile
        INSERT INTO public.users (id, person_id, shul_id, email, full_name, is_active)
        VALUES (
            NEW.id,
            v_person_id,
            v_shul_id,
            NEW.email,
            v_full_name,
            true
        )
        ON CONFLICT (id) DO UPDATE SET
            shul_id = EXCLUDED.shul_id,
            full_name = COALESCE(EXCLUDED.full_name, users.full_name),
            person_id = COALESCE(users.person_id, EXCLUDED.person_id);

        -- Assign Role
        INSERT INTO public.user_roles (user_id, shul_id, role)
        VALUES (NEW.id, v_shul_id, v_role)
        ON CONFLICT DO NOTHING;
    END IF;

    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        -- Verify logic: Log error but ensure auth user is created
        RAISE WARNING 'handle_new_user error: %', SQLERRM;
        RETURN NEW;
END;
$function$;
