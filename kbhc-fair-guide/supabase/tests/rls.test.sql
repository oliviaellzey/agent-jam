-- Row-level security tests. Each block raises an exception on failure.
\set ON_ERROR_STOP on
insert into auth.users values
  ('11111111-1111-1111-1111-111111111111', 'ana@kellogg.northwestern.edu'),
  ('22222222-2222-2222-2222-222222222222', 'ben@kellogg.northwestern.edu'),
  ('33333333-3333-3333-3333-333333333333', 'eve@gmail.com'),
  ('44444444-4444-4444-4444-444444444444', 'organizer@northwestern.edu');
insert into public.companies (id, name, hq_city, hq_state, funding_band, stage_group)
values ('cardiosense', 'Cardiosense', 'Chicago', 'IL', '$10M-$50M', 'Seed'),
       ('zite-ai', 'Zite AI', 'Champaign', 'IL', 'Undisclosed', 'Seed');
insert into public.representatives (company_id, name) values ('cardiosense', 'Megha Aggarwal');
insert into public.booths values ('1', 'booth-1', 'cardiosense');
insert into public.favorites (user_id, company_id, starred) values ('22222222-2222-2222-2222-222222222222', 'zite-ai', true);
insert into storage.objects (bucket_id, name) values ('logos', 'cardiosense.png');

-- 1. Signed out (anon): no access at all.
set role anon;
do $$ begin
  begin perform 1 from public.companies; raise exception 'FAIL anon could query companies';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.favorites; raise exception 'FAIL anon could query favorites';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 2. Allowed Kellogg student sees all company data.
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","email":"ana@kellogg.northwestern.edu"}';
do $$ begin
  assert (select count(*) from public.companies) = 2, 'FAIL student should see 2 companies';
  assert (select count(*) from public.representatives) = 1, 'FAIL student should see reps';
  assert (select count(*) from public.booths) = 1, 'FAIL student should see booths';
  assert (select count(*) from storage.objects) = 1, 'FAIL student should see logos';
end $$;

-- 3. Student can star, and sees only their own list (not Ben's).
insert into public.favorites (company_id, starred) values ('cardiosense', true);
do $$ begin
  assert (select count(*) from public.favorites) = 1, 'FAIL student should see only own favorites';
  assert (select user_id from public.favorites) = '11111111-1111-1111-1111-111111111111', 'FAIL wrong owner';
end $$;
-- Cannot write a row for someone else.
do $$ begin
  begin
    insert into public.favorites (user_id, company_id, starred) values ('22222222-2222-2222-2222-222222222222', 'cardiosense', true);
    raise exception 'FAIL student wrote another student''s favorite';
  exception when insufficient_privilege then null; end;
end $$;
-- Cannot change or delete Ben's row (silently affects zero rows).
update public.favorites set starred = false where user_id = '22222222-2222-2222-2222-222222222222';
delete from public.favorites where user_id = '22222222-2222-2222-2222-222222222222';
-- Cannot write company data or read the allow list.
do $$ begin
  begin insert into public.companies (id, name, hq_city, hq_state, funding_band, stage_group)
        values ('x', 'X', 'C', 'IL', 'Undisclosed', 'Seed');
        raise exception 'FAIL student inserted a company';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.allowed_emails; raise exception 'FAIL student read allow list';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select starred from public.favorites where user_id = '22222222-2222-2222-2222-222222222222') = true,
    'FAIL Ben''s favorite was changed by another student';
end $$;

-- 4. Signed in but not allowed (e.g. a gmail account): sees nothing.
set role authenticated;
set request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","email":"eve@gmail.com"}';
do $$ begin
  assert (select count(*) from public.companies) = 0, 'FAIL disallowed user saw companies';
  assert (select count(*) from public.booths) = 0, 'FAIL disallowed user saw booths';
  assert (select count(*) from storage.objects) = 0, 'FAIL disallowed user saw logos';
  begin insert into public.favorites (company_id, starred) values ('cardiosense', true);
        raise exception 'FAIL disallowed user could star';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 5. Adding an individual address to the allow list works with no code change.
insert into public.allowed_emails (kind, value) values ('email', 'organizer@northwestern.edu');
set role authenticated;
set request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","email":"Organizer@Northwestern.edu"}';
do $$ begin
  assert (select count(*) from public.companies) = 2, 'FAIL allow-listed organizer should see companies';
end $$;
reset role;

-- 6. Sign-up hook: rejects other domains, accepts Kellogg and allow-listed emails.
set role supabase_auth_admin;
do $$ begin
  assert public.hook_before_user_created('{"user":{"email":"eve@gmail.com"}}') ? 'error', 'FAIL hook allowed gmail';
  assert public.hook_before_user_created('{"user":{"email":"x@kellogg.northwestern.edu.evil.com"}}') ? 'error', 'FAIL hook allowed lookalike domain';
  assert public.hook_before_user_created('{"user":{"email":"x@northwestern.edu"}}') ? 'error', 'FAIL hook allowed other NU address';
  assert public.hook_before_user_created('{"user":{"email":"new@kellogg.northwestern.edu"}}') = '{}'::jsonb, 'FAIL hook rejected Kellogg';
  assert public.hook_before_user_created('{"user":{"email":"organizer@northwestern.edu"}}') = '{}'::jsonb, 'FAIL hook rejected allow-listed email';
end $$;
reset role;

select 'All row-level security tests passed' as result;
