-- 1) Ensure we can’t create duplicate app-users with the same email
create unique index if not exists users_email_lower_uidx
on public.users (lower(email));

-- 2) Ensure we can’t create duplicate member/person records per shul email
create unique index if not exists people_shul_email_lower_uidx
on public.people (shul_id, lower(email))
where email is not null;

-- 3) Ensure role links can’t be duplicated
create unique index if not exists user_roles_user_shul_role_uidx
on public.user_roles (user_id, shul_id, role);

-- 4) Make signup atomic and ensure Shul Admin is also a Member (+ has a person record)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shul_id uuid;
  v_shul_slug text;
  v_shul_name text;
  v_full_name text;
  v_first_name text;
  v_last_name text;
  v_person_id uuid;
begin
  v_shul_name := trim(new.raw_user_meta_data->>'shul_name');
  v_full_name := trim(coalesce(new.raw_user_meta_data->>'full_name', ''));

  if v_shul_name is null or v_shul_name = '' then
    raise exception 'Shul name is required for signup';
  end if;

  -- Generate slug from shul name
  v_shul_slug := lower(trim(regexp_replace(v_shul_name, '[^a-zA-Z0-9]+', '-', 'g')));
  v_shul_slug := trim(both '-' from v_shul_slug);

  if v_shul_slug is null or v_shul_slug = '' then
    raise exception 'Invalid shul name - must contain alphanumeric characters';
  end if;

  -- Prevent collisions / accidental joining
  select id into v_shul_id
  from public.shuls
  where slug = v_shul_slug
  limit 1;

  if v_shul_id is not null then
    raise exception 'A shul with this name already exists. Please use a different name or contact the shul administrator to be added.';
  end if;

  -- Create shul
  insert into public.shuls (name, slug)
  values (v_shul_name, v_shul_slug)
  returning id into v_shul_id;

  if v_shul_id is null then
    raise exception 'Failed to create shul record';
  end if;

  -- Create a matching person record so admins are also members
  if v_full_name = '' then
    v_first_name := 'Admin';
    v_last_name := 'User';
  else
    v_first_name := trim(split_part(v_full_name, ' ', 1));
    v_last_name := trim(substr(v_full_name, length(v_first_name) + 1));
    if v_last_name is null or v_last_name = '' then
      v_last_name := 'Admin';
    end if;
  end if;

  -- Reuse existing person row (defensive) else create
  select p.id into v_person_id
  from public.people p
  where p.shul_id = v_shul_id
    and p.email is not null
    and lower(p.email) = lower(new.email)
  limit 1;

  if v_person_id is null then
    insert into public.people (shul_id, email, first_name, last_name)
    values (v_shul_id, lower(new.email), v_first_name, v_last_name)
    returning id into v_person_id;
  end if;

  -- Create app user row linked to shul (+ person)
  insert into public.users (id, person_id, shul_id, email, full_name)
  values (new.id, v_person_id, v_shul_id, lower(new.email), nullif(v_full_name, ''));

  -- Assign roles: shul_admin implies member
  insert into public.user_roles (user_id, shul_id, role)
  values
    (new.id, v_shul_id, 'member'),
    (new.id, v_shul_id, 'shul_admin')
  on conflict do nothing;

  return new;
exception
  when others then
    raise exception 'Signup failed: %', sqlerrm;
end;
$$;

-- 5) Backfill: ensure any existing shul_admin also has member role
insert into public.user_roles (user_id, shul_id, role)
select ur.user_id, ur.shul_id, 'member'::public.app_role
from public.user_roles ur
where ur.role = 'shul_admin'
  and not exists (
    select 1
    from public.user_roles ur2
    where ur2.user_id = ur.user_id
      and ur2.shul_id = ur.shul_id
      and ur2.role = 'member'
  )
on conflict do nothing;

-- 6) Backfill: create/link a person record for existing users missing person_id
with need_person as (
  select u.id as user_id,
         u.shul_id,
         lower(u.email) as email,
         trim(coalesce(u.full_name, '')) as full_name
  from public.users u
  where u.shul_id is not null
    and u.person_id is null
),
existing_person as (
  select np.user_id, p.id as person_id
  from need_person np
  join public.people p
    on p.shul_id = np.shul_id
   and p.email is not null
   and lower(p.email) = np.email
),
created_person as (
  insert into public.people (shul_id, email, first_name, last_name)
  select np.shul_id,
         np.email,
         case
           when np.full_name = '' then 'Admin'
           else trim(split_part(np.full_name, ' ', 1))
         end as first_name,
         case
           when np.full_name = '' then 'User'
           else
             coalesce(nullif(trim(substr(np.full_name, length(trim(split_part(np.full_name, ' ', 1))) + 1)), ''), 'Admin')
         end as last_name
  from need_person np
  left join existing_person ep on ep.user_id = np.user_id
  where ep.user_id is null
  returning id, shul_id, email
),
resolved as (
  select np.user_id, ep.person_id
  from need_person np
  join existing_person ep on ep.user_id = np.user_id
  union all
  select np.user_id, p.id as person_id
  from need_person np
  join public.people p
    on p.shul_id = np.shul_id
   and p.email is not null
   and lower(p.email) = np.email
)
update public.users u
set person_id = r.person_id
from resolved r
where u.id = r.user_id
  and u.person_id is null;