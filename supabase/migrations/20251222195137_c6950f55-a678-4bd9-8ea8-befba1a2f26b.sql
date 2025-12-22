CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_mode TEXT;
  v_shul_id uuid;
  v_shul_slug text;
  v_shul_name text;
  v_full_name text;
  v_first_name text;
  v_last_name text;
  v_person_id uuid;
BEGIN
  v_shul_name := trim(new.raw_user_meta_data->>'shul_name');
  v_full_name := trim(coalesce(new.raw_user_meta_data->>'full_name', ''));

  -- MEMBER SIGNUP (join existing shul)
  IF v_shul_name IS NULL OR v_shul_name = '' THEN
    v_mode := 'member_join_shul';
    v_shul_id := nullif(trim(new.raw_user_meta_data->>'shul_id'), '')::uuid;

    IF v_shul_id IS NULL THEN
      RAISE EXCEPTION 'Shul is required for member signup';
    END IF;

    -- Ensure shul exists
    PERFORM 1
    FROM public.shuls s
    WHERE s.id = v_shul_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invalid shul';
    END IF;

    -- Must already exist as a member record (pre-added/invited)
    SELECT p.id
    INTO v_person_id
    FROM public.people p
    WHERE p.shul_id = v_shul_id
      AND p.email IS NOT NULL
      AND lower(p.email) = lower(new.email)
    LIMIT 1;

    IF v_person_id IS NULL THEN
      RAISE EXCEPTION 'No member record found for this email';
    END IF;

    -- Create app user row linked to shul (+ person)
    INSERT INTO public.users (id, person_id, shul_id, email, full_name)
    VALUES (new.id, v_person_id, v_shul_id, lower(new.email), nullif(v_full_name, ''));

    -- Assign roles: member
    INSERT INTO public.user_roles (user_id, shul_id, role)
    VALUES (new.id, v_shul_id, 'member')
    ON CONFLICT DO NOTHING;

    RAISE LOG 'signup ok: mode=%, user_id=%, shul_id=%', v_mode, new.id, v_shul_id;
    RETURN new;
  END IF;

  -- ADMIN SIGNUP (create new shul)
  v_mode := 'admin_create_shul';

  IF v_shul_name IS NULL OR v_shul_name = '' THEN
    RAISE EXCEPTION 'Shul name is required for signup';
  END IF;

  -- Generate slug from shul name
  v_shul_slug := lower(trim(regexp_replace(v_shul_name, '[^a-zA-Z0-9]+', '-', 'g')));
  v_shul_slug := trim(both '-' from v_shul_slug);

  IF v_shul_slug IS NULL OR v_shul_slug = '' THEN
    RAISE EXCEPTION 'Invalid shul name - must contain alphanumeric characters';
  END IF;

  -- Prevent collisions / accidental joining
  SELECT id INTO v_shul_id
  FROM public.shuls
  WHERE slug = v_shul_slug
  LIMIT 1;

  IF v_shul_id IS NOT NULL THEN
    RAISE EXCEPTION 'A shul with this name already exists. Please use a different name or contact the shul administrator to be added.';
  END IF;

  -- Create shul
  INSERT INTO public.shuls (name, slug)
  VALUES (v_shul_name, v_shul_slug)
  RETURNING id INTO v_shul_id;

  IF v_shul_id IS NULL THEN
    RAISE EXCEPTION 'Failed to create shul record';
  END IF;

  -- Create a matching person record so admins are also members
  IF v_full_name = '' THEN
    v_first_name := 'Admin';
    v_last_name := 'User';
  ELSE
    v_first_name := trim(split_part(v_full_name, ' ', 1));
    v_last_name := trim(substr(v_full_name, length(v_first_name) + 1));
    IF v_last_name IS NULL OR v_last_name = '' THEN
      v_last_name := 'Admin';
    END IF;
  END IF;

  -- Reuse existing person row (defensive) else create
  SELECT p.id INTO v_person_id
  FROM public.people p
  WHERE p.shul_id = v_shul_id
    AND p.email IS NOT NULL
    AND lower(p.email) = lower(new.email)
  LIMIT 1;

  IF v_person_id IS NULL THEN
    INSERT INTO public.people (shul_id, email, first_name, last_name)
    VALUES (v_shul_id, lower(new.email), v_first_name, v_last_name)
    RETURNING id INTO v_person_id;
  END IF;

  -- Create app user row linked to shul (+ person)
  INSERT INTO public.users (id, person_id, shul_id, email, full_name)
  VALUES (new.id, v_person_id, v_shul_id, lower(new.email), nullif(v_full_name, ''));

  -- Assign roles: shul_admin implies member
  INSERT INTO public.user_roles (user_id, shul_id, role)
  VALUES
    (new.id, v_shul_id, 'member'),
    (new.id, v_shul_id, 'shul_admin')
  ON CONFLICT DO NOTHING;

  RAISE LOG 'signup ok: mode=%, user_id=%, shul_id=%', v_mode, new.id, v_shul_id;

  RETURN new;
EXCEPTION
  WHEN OTHERS THEN
    RAISE LOG 'signup failed: mode=%, user_id=%, err=%', coalesce(v_mode, 'unknown'), new.id, SQLERRM;
    RAISE EXCEPTION 'Signup failed: %', SQLERRM;
END;
$function$;