create table if not exists public.form_submissions (
  id uuid not null default gen_random_uuid(),
  created_at timestamp with time zone not null default now(),
  form_id uuid not null references public.forms(id) on delete cascade,
  shul_id uuid not null references public.shuls(id),
  person_id uuid references public.people(id) on delete set null,
  submission_data jsonb not null default '{}'::jsonb,
  
  constraint form_submissions_pkey primary key (id)
);

-- Enable RLS
alter table public.form_submissions enable row level security;

-- Policies
create policy "Enable read access for shul admins"
on public.form_submissions
for select
to authenticated
using (
  shul_id in (
    select shul_id from users where id = auth.uid()
  )
);

create policy "Enable insert for everyone (public forms)"
on public.form_submissions
for insert
to anon, authenticated
with check (true);

-- Index for faster lookups
create index if not exists idx_form_submissions_form_id on public.form_submissions(form_id);
create index if not exists idx_form_submissions_shul_id on public.form_submissions(shul_id);
