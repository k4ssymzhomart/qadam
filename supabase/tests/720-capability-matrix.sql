-- US-QA-01: every denied cell of docs/01 §3.3 that involves student data, asserted per role.
begin;
select plan(19);

-- Guest × CAP-A5, A6, A7, B7, C4, C5
select tests.clear_authentication();
select throws_ok($$ select id from public.profiles $$, '42501', null, 'guest × CAP-A5: no student cards');
select throws_ok($$ select full_name from public.profile_private $$, '42501', null, 'guest × CAP-A6: no legal names');
select throws_ok($$ select user_id from public.profile_private $$, '42501', null, 'guest × CAP-A7: no contacts');
select throws_ok($$ select user_id from public.initiative_signups $$, '42501', null, 'guest × CAP-B7: no participant lists');
select throws_ok($$ select id from public.works $$, '42501', null, 'guest × CAP-C4: no works table');
select throws_ok($$ select id from public.work_files $$, '42501', null, 'guest × CAP-C5: no file rows');
select results_eq($$ select count(*)::int from public.global_search('Аружан') where section = 'profiles' $$, array[0],
                  'guest × CAP-A5: search never returns people');

-- Student × CAP-B7, CAP-C6, CAP-A7
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int from public.initiative_signups where user_id <> auth.uid() $$, array[0],
                  'student × CAP-B7: only her own signups');
select results_eq($$ select count(*)::int from public.work_reviews where work_id = '50000000-0000-4000-a000-000000000001' $$, array[0],
                  'student × CAP-C6: no reviews (marks, comments) of another student''s work');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 5::smallint, 'ok') $$,
                 '42501', null, 'student × CAP-C6: cannot review');
select throws_ok($$ select email from public.profile_private where user_id = auth.uid() $$, '42501', null,
                 'student × CAP-A7: contacts only via the Auth session and the data export');

-- Teacher × CAP-A7
select tests.authenticate_as('teacher');
select throws_ok($$ select email, phone from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                 '42501', null, 'teacher × CAP-A7: no student email or phone');

-- Committee × students without opt-in, marks and comments
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int from public.profiles where role = 'student' and not committee_visible $$, array[0],
                  'committee × no opt-in: invisible cards');
select throws_ok($$ select public.committee_student_detail('10000000-0000-4000-a000-000000000007') $$, 'P0002', null,
                 'committee × no opt-in: no portfolio');
select results_eq($$ select count(*)::int from public.work_reviews $$, array[0], 'committee × comments: no review rows');
select results_eq($$ select count(*)::int from public.works $$, array[0], 'committee × works: masked RPCs only (Δ5)');
select results_eq($$ select count(*)::int from public.certificates $$, array[0], 'committee × certificates: masked RPCs only (Δ5)');
select results_eq($$ select jsonb_path_exists(public.committee_student_detail('10000000-0000-4000-a000-000000000005'), '$.works[*].grade')
                       or jsonb_path_exists(public.committee_student_detail('10000000-0000-4000-a000-000000000005'), '$.certificates[*].grade') $$,
                  array[false], 'committee × marks: no grade anywhere in the portfolio (Δ5)');
select results_eq($$ select count(*)::int from public.profile_private where user_id <> auth.uid() $$, array[0],
                  'committee × PII: never reads profile_private directly');
select * from finish();
rollback;
