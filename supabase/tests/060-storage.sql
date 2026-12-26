-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(9);
insert into storage.objects (bucket_id, name) values
  ('work-files', '50000000-0000-4000-a000-000000000001/a.pdf'),   -- reviewed, public
  ('work-files', '50000000-0000-4000-a000-000000000002/b.pdf'),   -- reviewed, school
  ('work-files', '50000000-0000-4000-a000-000000000005/c.pdf'),   -- aru's draft
  ('work-files', 'not-a-uuid/d.pdf'),
  ('work-files', '50000000-0000-4000-a000-000000000001/cover.webp'),
  ('work-files', '50000000-0000-4000-a000-000000000001/orphan.pdf'),   -- left behind by a cut-off upload: no row, no cover
  ('work-files', '50000000-0000-4000-a000-000000000005/orphan.pdf');
-- G14 of P4: a file is readable when the work names it (Δ4); before, the folder was enough
insert into public.work_files (work_id, uploaded_by, storage_path, file_name, mime_type, size_bytes) values
  ('50000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000005', '50000000-0000-4000-a000-000000000001/a.pdf', 'a.pdf', 'application/pdf', 10),
  ('50000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000007', '50000000-0000-4000-a000-000000000002/b.pdf', 'b.pdf', 'application/pdf', 10),
  ('50000000-0000-4000-a000-000000000005', '10000000-0000-4000-a000-000000000005', '50000000-0000-4000-a000-000000000005/c.pdf', 'c.pdf', 'application/pdf', 10);
update public.works set cover_path = '50000000-0000-4000-a000-000000000001/cover.webp' where id = '50000000-0000-4000-a000-000000000001';
select tests.clear_authentication();
select results_eq($$ select name from storage.objects where bucket_id = 'work-files' order by name $$,
                  array['50000000-0000-4000-a000-000000000001/a.pdf', '50000000-0000-4000-a000-000000000001/cover.webp'],
                  'guest: only the files and covers of reviewed public works');
select tests.authenticate_as('s4');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files' $$, array[3],
                  'schoolmate: public + school works, never drafts');
select is_empty($$ select name from storage.objects where name like '%orphan%' $$, 'nor what a cut-off upload left behind');
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files'
                     and name like '50000000-0000-4000-a000-000000000005/%' $$, array[2], 'author sees own draft files, also those without a row');
select is_empty($$ select name from storage.objects where name = '50000000-0000-4000-a000-000000000001/orphan.pdf' $$,
                'after the review a leftover is closed for the author too');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('work-files', '50000000-0000-4000-a000-000000000002/evil.pdf') $$,
                 '42501', null, 'cannot upload into someone else''s work');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('work-files', '50000000-0000-4000-a000-000000000005/new.pdf') $$,
                'can upload into own draft');
select tests.authenticate_as('teacher');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files' $$, array[3], 'staff: the files of sent works, no drafts');
select tests.authenticate_as('admin');
select is_empty($$ select name from storage.objects where name = 'not-a-uuid/d.pdf' $$, 'an object outside every work belongs to nobody');
select * from finish();
rollback;
