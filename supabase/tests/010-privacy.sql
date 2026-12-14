-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(22);
select set_config('t.hours_code', (select code from public.certificates where kind = 'volunteer_hours' limit 1), true);

-- Guest
select tests.clear_authentication();
select throws_ok($$ select * from public.profiles $$, '42501', null, 'guest cannot read profiles');
select throws_ok($$ select * from public.profile_private $$, '42501', null, 'guest cannot read PII');
select throws_ok($$ select * from public.works $$, '42501', null, 'guest cannot read the works table');
select results_eq($$ select count(*)::int from public.showcase_works() $$, array[2], 'showcase = reviewed + public works only (W1, W6)');
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000001' $$,
                  array['Star-9'], 'pseudonymous work shows the pseudonym');
select results_eq($$ select count(*)::int from public.showcase_works()
                     where id = '50000000-0000-4000-a000-000000000006' and author_label is null $$, array[1], 'anonymous work has no label');
select results_eq($$ select count(*)::int from public.global_search('Аружан') where section = 'profiles' $$, array[0],
                  'guests never get profiles from search');
select results_eq($$ select holder from public.verify_certificate(current_setting('t.hours_code')) $$, array['Аружан С.'],
                  'verify page shows the short name only');

-- Schoolmate (verified student, not the author)
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int from public.profile_private where user_id <> auth.uid() $$, array[0], 'no other student''s PII');
select results_eq($$ select count(*)::int from public.profiles where id = '10000000-0000-4000-a000-000000000005' $$, array[1],
                  'schoolmate sees the card');
select results_eq($$ select count(*)::int from public.works where id = '50000000-0000-4000-a000-000000000001' $$, array[0],
                  'schoolmate cannot read the base row of a pseudonymous work');
select results_eq($$ select (public.get_work('50000000-0000-4000-a000-000000000001') ->> 'author_id') is null $$, array[true],
                  'get_work masks the author id');
select results_eq($$ select public.get_work('50000000-0000-4000-a000-000000000001') ->> 'author_label' $$, array['Star-9'],
                  'get_work shows the pseudonym');
select results_eq($$ select count(*)::int from public.profiles where id = '10000000-0000-4000-a000-000000000008' $$, array[0],
                  'unverified students are hidden from schoolmates');

-- Unverified student, pending teacher
select tests.authenticate_as('erasyl');
select results_eq($$ select count(*)::int from public.profiles $$, array[1], 'unverified student sees only own profile');
select results_eq($$ select count(*)::int from public.school_works() $$, array[0], 'unverified student gets no school feed');
select tests.authenticate_as('teacher_pending');
select results_eq($$ select count(*)::int from public.profiles $$, array[1], 'pending teacher sees only own profile');

-- Verified teacher
select tests.authenticate_as('teacher');
select results_eq($$ select count(*)::int from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array[1], 'own-school teacher reads student PII');

-- Committee
select tests.authenticate_as('committee');
select results_eq($$ select id from public.profiles where role = 'student' $$,
                  $$ values ('10000000-0000-4000-a000-000000000005'::uuid) $$, 'committee sees opted-in students only');
select results_eq($$ select count(*)::int from public.profile_private where user_id <> auth.uid() $$, array[0],
                  'committee never reads students'' profile_private');
select results_eq($$ select public.committee_student_detail('10000000-0000-4000-a000-000000000005') ->> 'full_name' $$,
                  array['Сейткали Аружан'], 'audited detail returns the legal name');
select throws_ok($$ select public.committee_student_detail('10000000-0000-4000-a000-000000000007') $$, 'P0002', null,
                 'non-opted-in student is invisible');
select * from finish();
rollback;
