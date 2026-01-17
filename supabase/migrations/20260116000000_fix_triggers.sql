-- Migration: Fix handle_new_user robustness (Re-applying as new migration to ensure execution)
-- Original logic from 20260113130000_fix_handle_new_user_robustness.sql

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
    v_shul_name text;
    v_full_name text;
    v_new_shul_id uuid;
    v_user_role text; -- 'shul_admin', 'member', etc.
BEGIN
    -- Extract metadata
    v_shul_name := new.raw_user_meta_data ->> 'shul_name';
    v_full_name := new.raw_user_meta_data ->> 'full_name';
    
    -- 1. ALWAYS create the public.users record
    -- This ensures the user exists in our system even if they don't have a shul yet (e.g. invited users)
    INSERT INTO public.users (id, email, full_name)
    VALUES (new.id, new.email, v_full_name);

    -- 2. If shul_name IS provided, this is a "Sign Up & Create Shul" flow
    IF v_shul_name IS NOT NULL THEN
        
        -- Create the new Shul
        INSERT INTO public.shuls (name, created_by)
        VALUES (v_shul_name, new.id)
        RETURNING id INTO v_new_shul_id;

        -- Assign the user as the Admin of this new Shul
        INSERT INTO public.user_roles (user_id, shul_id, role)
        VALUES (new.id, v_new_shul_id, 'shul_admin');

        -- (Optional) Create a default Person/Member record for them in this shul?
        -- Usually admin is also a member, but depends on logic. 
        -- For now, we just establish the Role linkage.

    END IF;

    -- 3. Check for Pending Invites (Advanced)
    -- If we have an 'invites' table, we could look up by email match 
    -- and auto-accept or link them here. 
    -- For now, we assume the invite accept flow handles the role creation separately, 
    -- or will happen after they log in.

    RETURN NEW;
END;
$$;
