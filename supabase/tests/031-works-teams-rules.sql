-- Δ4 · P4 · works and teams rules (docs/03 §6.7 Δ4, R7) + gap fills G1–G3 (prompts/P4 §5.1). Rolled back at the end.
-- G8 (PROGRESS.md › P4 › Decisions): where the prompt's R7 has the pseudonym of a young author who signs by name, there is no label.
begin;
select plan(24);

-- Setup as postgres (ids from supabase/seed.sql)
update public.works set visibility = 'public' where id = '50000000-0000-4000-a000-000000000002';   -- dana's work, signed by name
update public.profiles set grade = 7 where id = '10000000-0000-4000-a000-000000000007';             -- dana -> grade 7
insert into public.work_files (work_id, uploaded_by, storage_path, file_name, mime_type, size_bytes)
values ('50000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000006',
        '50000000-0000-4000-a000-000000000006/0f8c2a52-6c3e-4c55-9d2f-3a1b7e9c4d10.pdf', 'Касымов_карта.pdf', 'application/pdf', 1000);
insert into public.works (id, type, author_id, school_id, team_id, title, status, visibility, author_display)
values ('50000000-0000-4000-a000-000000000007', 'project', '10000000-0000-4000-a000-000000000006',
        '00000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001', 'Черновик команды', 'draft', 'school', 'pseudonym');
insert into public.teams (id, school_id, owner_id, name)
select ('30000000-0000-4000-a000-0000000000' || v.n)::uuid, '00000000-0000-4000-a000-000000000001', v.o, 'T' || v.n
from (values (11, '10000000-0000-4000-a000-000000000005'::uuid), (12, '10000000-0000-4000-a000-000000000006'::uuid),
             (13, '10000000-0000-4000-a000-000000000015'::uuid), (14, '10000000-0000-4000-a000-000000000017'::uuid),
             (15, '10000000-0000-4000-a000-000000000018'::uuid), (16, '10000000-0000-4000-a000-000000000009'::uuid)) v(n, o);
insert into public.team_applications (team_id, applicant_id)                                         -- s2: 5 pending
select ('30000000-0000-4000-a000-0000000000' || n)::uuid, '10000000-0000-4000-a000-000000000016' from generate_series(11, 15) n;

select has_column('public', 'works', 'public_author_label', 'works.public_author_label exists');

-- Guest
select tests.clear_authentication();
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000002' $$,
                  array[null::text], 'grade 7 + signed by name: the showcase shows neither the name nor the pseudonym (R7, G8)');
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000001' $$,
                  array['Star-9'], 'a work signed with the pseudonym keeps it');
select results_eq($$ select subtitle from public.global_search('Умная') where section = 'works'
                       and id = '50000000-0000-4000-a000-000000000002' $$,
                  array[''], 'guest search uses the public label');
select is((select count(*)::int from jsonb_array_elements(public.showcase_work('50000000-0000-4000-a000-000000000001') -> 'files') f
           where f ->> 'file_name' is not null), 0, 'guest: no file names on a pseudonymous work');
select results_eq($$ select (public.showcase_work('50000000-0000-4000-a000-000000000001') -> 'files' -> 0 ->> 'position')::int $$,
                  array[1], 'files carry a 1-based position');

-- A committee member without dana's opt-in reads the work only as a public one
select tests.authenticate_as('committee');
select results_eq($$ select public.get_work('50000000-0000-4000-a000-000000000002') ->> 'author_label' $$,
                  array[null::text], 'outside the school: get_work returns the public label');
select results_eq($$ select (public.get_work('50000000-0000-4000-a000-000000000002') ->> 'author_id') is null $$,
                  array[true], 'outside the school: no author id');

-- Schoolmate
select tests.authenticate_as('s4');
select results_eq($$ select author_label from public.school_works() where id = '50000000-0000-4000-a000-000000000002' $$,
                  array['Дана О.'], 'schoolmates still see the name');
select is((select count(*)::int from jsonb_array_elements(public.get_work('50000000-0000-4000-a000-000000000006') -> 'files') f
           where f ->> 'file_name' is not null), 0, 'schoolmate: no file names on an anonymous work');

-- Author
select tests.authenticate_as('timur');
select results_eq($$ select public.get_work('50000000-0000-4000-a000-000000000006') -> 'files' -> 0 ->> 'file_name' $$,
                  array['Касымов_карта.pdf'], 'the author keeps the real file name');

-- Recompute on pseudonym and grade changes
select tests.authenticate_as_service_role();
update public.profile_private set pseudonym = 'GreenHouse-2' where user_id = '10000000-0000-4000-a000-000000000007';
update public.profile_private set pseudonym = 'Star-10' where user_id = '10000000-0000-4000-a000-000000000005';
select tests.clear_authentication();
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000001' $$,
                  array['Star-10'], 'a pseudonym change refreshes the public label');
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000002' $$,
                  array[null::text], 'and never adds one to a hidden name');
select tests.authenticate_as_service_role();
update public.profiles set grade = 10 where id = '10000000-0000-4000-a000-000000000007';
select tests.clear_authentication();
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000002' $$,
                  array['Дана О.'], 'from grade 9 the showcase shows the name again');

-- Δ4.3 applications cap
select tests.authenticate_as('s2');
select throws_ok($$ select public.apply_to_team('30000000-0000-4000-a000-000000000016') $$, 'P0001', 'too_many_applications',
                 'a 6th pending application is refused');
select results_eq($$ select public.apply_to_team('30000000-0000-4000-a000-000000000011')
                     = (select a.id from public.team_applications a where a.team_id = '30000000-0000-4000-a000-000000000011'
                          and a.applicant_id = auth.uid() and a.status = 'pending') $$,
                  array[true], 'retrying an existing application stays idempotent');
select tests.authenticate_as('erasyl');
select throws_ok($$ select public.apply_to_team('30000000-0000-4000-a000-000000000011') $$, '42501', 'only_verified_students',
                 'denied path: an unverified student cannot apply');

-- Δ4.2 project team cap
select tests.authenticate_as_service_role();
insert into public.team_members (team_id, user_id)
select '30000000-0000-4000-a000-000000000002', u from unnest(array[
  '10000000-0000-4000-a000-000000000005', '10000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000015',
  '10000000-0000-4000-a000-000000000016', '10000000-0000-4000-a000-000000000017', '10000000-0000-4000-a000-000000000009',
  '10000000-0000-4000-a000-000000000010']::uuid[]) u;                                         -- Eco Coders: dana + 7 = 8
select throws_ok($$ insert into public.team_members (team_id, user_id)
                    values ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000011') $$,
                 'P0001', 'team_full', 'a project team stops at 8 people');

-- G2: the leaver's role reopens
select tests.authenticate_as('aru');
delete from public.team_members where team_id = '30000000-0000-4000-a000-000000000001' and user_id = auth.uid();
select results_eq($$ select filled_count::int, is_open from public.team_roles where id = '31000000-0000-4000-a000-000000000002' $$,
                  $$ values (0, true) $$, 'the leaver''s role opens again');

-- G3: only the author changes the signature
select tests.authenticate_as('s1');
select throws_ok($$ update public.works set author_display = 'name' where id = '50000000-0000-4000-a000-000000000007' $$,
                 '42501', 'only_author_changes_signature', 'a teammate cannot change the author''s signature');
select lives_ok($$ update public.works set title = 'Черновик команды v2' where id = '50000000-0000-4000-a000-000000000007' $$,
                'a teammate can still edit the content');
select tests.authenticate_as('timur');
select lives_ok($$ update public.works set author_display = 'name' where id = '50000000-0000-4000-a000-000000000007' $$,
                'the author can change the signature');

-- The label column is never client-writable
select tests.authenticate_as('aru');
select throws_ok($$ update public.works set public_author_label = 'x' where id = '50000000-0000-4000-a000-000000000005' $$,
                 '42501', null, 'public_author_label is not writable by clients');

-- docs/03 §7.5: the secret key (service_role) can run the helpers of the INVOKER works trigger
select ok(has_function_privilege('service_role', 'private.compute_public_author_label(uuid, public.author_display)', 'execute'),
          'secret-key writes can run the works trigger helpers');

select * from finish();
rollback;
