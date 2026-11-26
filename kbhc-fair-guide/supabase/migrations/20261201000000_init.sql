-- KBHC Startup & Growth Fair Student Guide: schema, row-level security and sign-up rule.
-- Run once in the Supabase SQL editor (or `supabase db push`). Safe to read top to bottom.

-- ---------------------------------------------------------------------------
-- Who may sign in: whole domains and individual addresses (a setting, not code).
-- ---------------------------------------------------------------------------
create table if not exists public.allowed_emails (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('domain', 'email')),
  value text not null unique check (value = lower(value) and value !~ '^@'),
  note text,
  created_at timestamptz not null default now()
);

insert into public.allowed_emails (kind, value, note)
values ('domain', 'kellogg.northwestern.edu', 'Kellogg students')
on conflict (value) do nothing;

-- True when the address is on the allow list (exact email, or its domain).
create or replace function public.is_allowed_email(addr text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.allowed_emails a
    where (a.kind = 'email' and a.value = lower(trim(addr)))
       or (a.kind = 'domain' and a.value = split_part(lower(trim(addr)), '@', 2))
  );
$$;

-- The signed-in user's email, from the verified JWT.
create or replace function public.current_user_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.is_allowed_email(auth.jwt() ->> 'email'), false);
$$;

-- ---------------------------------------------------------------------------
-- Company data (written only by the import script with the service-role key).
-- ---------------------------------------------------------------------------
create table if not exists public.companies (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  hq_city text not null,
  hq_state text not null,
  year_founded int,
  total_funding_raw text,
  total_funding_usd_m numeric,
  funding_band text not null check (funding_band in ('<$1M', '$1M-$10M', '$10M-$50M', '$50M+', 'Undisclosed')),
  stage_raw text,
  stage_group text not null check (stage_group in (
    'Pre-Seed', 'Seed', 'Series A', 'Series B+', 'Growth', 'Early Stage (unspecified)',
    'Accelerator / Incubator', 'Public', 'Privately Held (unspecified)')),
  hiring_full_time boolean not null default false,
  hiring_summer_internship boolean not null default false,
  hiring_in_quarter_paid boolean not null default false,
  hiring_in_quarter_unpaid boolean not null default false,
  description text,
  blurb text check (blurb is null or char_length(blurb) <= 140),
  focus_areas text[] not null default '{}',
  kellogg_alum_founder boolean,
  kellogg_founder_note text,
  website_url text,
  linkedin_company_url text,
  logo_path text,
  updated_at timestamptz not null default now()
);

create table if not exists public.representatives (
  id bigint generated always as identity primary key,
  company_id text not null references public.companies (id) on delete cascade,
  position int not null default 0,
  name text not null,
  title text,
  past_roles text,
  linkedin_url text,
  unique (company_id, position)
);

create table if not exists public.booths (
  booth_number text primary key,
  map_shape_id text not null,
  company_id text unique references public.companies (id) on delete set null
);

create table if not exists public.import_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  company_count int not null
);

-- ---------------------------------------------------------------------------
-- Per-student favorites, visited marks and notes. Private to each student.
-- ---------------------------------------------------------------------------
create table if not exists public.favorites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company_id text not null references public.companies (id) on delete cascade,
  starred boolean not null default false,
  starred_at timestamptz,
  visited boolean not null default false,
  visited_at timestamptz,
  note text check (note is null or char_length(note) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (user_id, company_id)
);

-- ---------------------------------------------------------------------------
-- Row-level security. Signed-out visitors (anon) can read nothing.
-- ---------------------------------------------------------------------------
alter table public.allowed_emails enable row level security;
alter table public.companies enable row level security;
alter table public.representatives enable row level security;
alter table public.booths enable row level security;
alter table public.import_runs enable row level security;
alter table public.favorites enable row level security;

revoke all on public.allowed_emails, public.companies, public.representatives, public.booths,
  public.import_runs, public.favorites from anon;
revoke all on public.allowed_emails from authenticated;
grant select on public.companies, public.representatives, public.booths, public.import_runs to authenticated;
grant select, insert, update, delete on public.favorites to authenticated;
revoke execute on function public.is_allowed_email(text) from public, anon, authenticated;

drop policy if exists "allowed users read companies" on public.companies;
create policy "allowed users read companies" on public.companies
  for select to authenticated using (public.current_user_allowed());

drop policy if exists "allowed users read representatives" on public.representatives;
create policy "allowed users read representatives" on public.representatives
  for select to authenticated using (public.current_user_allowed());

drop policy if exists "allowed users read booths" on public.booths;
create policy "allowed users read booths" on public.booths
  for select to authenticated using (public.current_user_allowed());

drop policy if exists "allowed users read import runs" on public.import_runs;
create policy "allowed users read import runs" on public.import_runs
  for select to authenticated using (public.current_user_allowed());

drop policy if exists "students manage own favorites" on public.favorites;
create policy "students manage own favorites" on public.favorites
  for all to authenticated
  using (user_id = auth.uid() and public.current_user_allowed())
  with check (user_id = auth.uid() and public.current_user_allowed());

-- Cross-device sync: stream favorites changes (RLS still applies to each subscriber).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'favorites') then
    alter publication supabase_realtime add table public.favorites;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Server-side sign-up rule: a "Before User Created" auth hook. A disallowed
-- email never gets an account, so it never receives a code or a session.
-- Turn it on in Dashboard → Authentication → Hooks → Before User Created →
-- Postgres function → public.hook_before_user_created.
-- ---------------------------------------------------------------------------
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  addr text := event -> 'user' ->> 'email';
begin
  if addr is null or not public.is_allowed_email(addr) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'This guide is for Kellogg students. Please use your @kellogg.northwestern.edu email.'));
  end if;
  return '{}'::jsonb;
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant execute on function public.is_allowed_email(text) to supabase_auth_admin;
grant select on public.allowed_emails to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Logos: private storage bucket, readable only by allowed signed-in users.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('logos', 'logos', false)
on conflict (id) do nothing;

drop policy if exists "allowed users read logos" on storage.objects;
create policy "allowed users read logos" on storage.objects
  for select to authenticated using (bucket_id = 'logos' and public.current_user_allowed());
