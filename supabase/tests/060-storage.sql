-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(5);
insert into storage.objects (bucket_id, name) values
  ('work-files', '50000000-0000-4000-a000-000000000001/a.pdf'),   -- reviewed, public
  ('work-files', '50000000-0000-4000-a000-000000000002/b.pdf'),   -- reviewed, school
  ('work-files', '50000000-0000-4000-a000-000000000005/c.pdf'),   -- aru's draft
  ('work-files', 'not-a-uuid/d.pdf');
select tests.clear_authentication();
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files' $$, array[1],
                  'guest: only files of reviewed public works');
select tests.authenticate_as('s4');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files' $$, array[2],
                  'schoolmate: public + school works, never drafts');
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files'
                     and name like '50000000-0000-4000-a000-000000000005/%' $$, array[1], 'author sees own draft files');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('work-files', '50000000-0000-4000-a000-000000000002/evil.pdf') $$,
                 '42501', null, 'cannot upload into someone else''s work');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('work-files', '50000000-0000-4000-a000-000000000005/new.pdf') $$,
                'can upload into own draft');
select * from finish();
rollback;
