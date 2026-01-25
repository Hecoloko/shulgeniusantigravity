-- Trigger function to grant access to existing users when added to people table
CREATE OR REPLACE FUNCTION public.grant_access_to_existing_user()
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

    -- Look for existing user with this email
    SELECT id INTO v_user_id
    FROM public.users
    WHERE email = NEW.email
    LIMIT 1;

    -- If user exists, grant role
    IF v_user_id IS NOT NULL THEN
        -- Insert into user_roles if not exists
        INSERT INTO public.user_roles (user_id, shul_id, role)
        VALUES (v_user_id, NEW.shul_id, 'member')
        ON CONFLICT (user_id, shul_id, role) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

-- Create the trigger
DROP TRIGGER IF EXISTS on_person_email_match ON public.people;
CREATE TRIGGER on_person_email_match
AFTER INSERT OR UPDATE OF email ON public.people
FOR EACH ROW
EXECUTE FUNCTION public.grant_access_to_existing_user();
