-- Function to link person to user based on email
CREATE OR REPLACE FUNCTION public.link_person_to_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid;
BEGIN
    -- Only proceed if email is present
    IF NEW.email IS NULL THEN
        RETURN NEW;
    END IF;

    -- Find matching user in auth.users
    SELECT id INTO v_user_id
    FROM auth.users
    WHERE email = NEW.email;

    -- If user exists in auth.users
    IF v_user_id IS NOT NULL THEN
        -- 1. Ensure user exists in public.users
        IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = v_user_id) THEN
            INSERT INTO public.users (id, email, full_name)
            VALUES (
                v_user_id, 
                NEW.email, 
                NEW.first_name || ' ' || NEW.last_name
            );
        END IF;

        -- 2. Ensure they have a role in this shul
        IF NOT EXISTS (
            SELECT 1 FROM public.user_roles 
            WHERE user_id = v_user_id AND shul_id = NEW.shul_id
        ) THEN
            INSERT INTO public.user_roles (user_id, shul_id, role)
            VALUES (v_user_id, NEW.shul_id, 'member');
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- Trigger to fire on insert or update of people
DROP TRIGGER IF EXISTS on_person_email_change ON public.people;

CREATE TRIGGER on_person_email_change
AFTER INSERT OR UPDATE OF email ON public.people
FOR EACH ROW
EXECUTE FUNCTION public.link_person_to_user_role();

-- Backfill: Fix existing missing links
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN 
        SELECT u.id as user_id, u.email, p.shul_id, p.first_name, p.last_name
        FROM public.people p
        JOIN auth.users u ON p.email = u.email
        WHERE NOT EXISTS (
            SELECT 1 
            FROM public.user_roles ur 
            WHERE ur.user_id = u.id AND ur.shul_id = p.shul_id
        )
    LOOP
        -- 1. Ensure public.users exists
        IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = r.user_id) THEN
            INSERT INTO public.users (id, email, full_name)
            VALUES (r.user_id, r.email, r.first_name || ' ' || r.last_name);
        END IF;

        -- 2. Insert role
        INSERT INTO public.user_roles (user_id, shul_id, role)
        VALUES (r.user_id, r.shul_id, 'member');
    END LOOP;
END;
$$;
