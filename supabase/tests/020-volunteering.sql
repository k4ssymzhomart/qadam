-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(15);
-- Δ3 item 13: zavuch created and approved I3, so this account is its curator; the plain teacher is not.
select set_config('t.dana_i3', (select id::text from public.initiative_signups
  where initiative_id = '20000000-0000-4000-a000-000000000003' and user_id = '10000000-0000-4000-a000-000000000007'), true);
select tests.authenticate_as('s3');
select results_eq($$ select status::text from public.join_initiative('20000000-0000-4000-a000-000000000001') $$, array['waitlisted'],
                  'full initiative puts the student on the waitlist');
select results_eq($$ select waitlist_position from public.join_initiative('20000000-0000-4000-a000-000000000001') $$, array[2],
                  'second tap is idempotent and keeps the queue position');
select tests.authenticate_as('erasyl');
select throws_ok($$ select * from public.join_initiative('20000000-0000-4000-a000-000000000001') $$, '42501', null,
                 'unverified student cannot join');
select tests.authenticate_as('aru');
select results_eq($$ select promoted from public.leave_initiative('20000000-0000-4000-a000-000000000001') $$, array[1],
                  'leaving promotes the first in the queue');
select tests.authenticate_as_service_role();
select results_eq($$ select status::text from public.initiative_signups
                     where initiative_id = '20000000-0000-4000-a000-000000000001' and user_id = '10000000-0000-4000-a000-000000000016' $$,
                  array['registered'], 'first in queue (s2) promoted, FIFO');
select results_eq($$ select registered_count <= capacity from public.initiatives where id = '20000000-0000-4000-a000-000000000001' $$,
                  array[true], 'capacity never exceeded');
select tests.authenticate_as('timur');
select results_eq($$ select result from public.mark_attendance('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000017') $$,
                  array['marked'], 'student coordinator (school grant) marks attendance');
select throws_ok($$ select * from public.confirm_attendance('20000000-0000-4000-a000-000000000003') $$, '42501', null,
                 'students cannot confirm participation');
select tests.authenticate_as('teacher');
select results_eq($$ select count(*)::int from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-000000000003' $$,
                  array[0], 'a teacher who is not the curator sees no participants');
select throws_ok($$ select * from public.confirm_attendance('20000000-0000-4000-a000-000000000003') $$, '42501', null,
                 'a teacher who is not the curator cannot confirm');
select throws_ok($$ select * from public.mark_attendance('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000007') $$,
                 '42501', null, 'a teacher who is not the curator cannot mark');
select throws_ok($$ select public.set_signup_hours(current_setting('t.dana_i3')::uuid, 1, 'Ушла раньше') $$, '42501', null,
                 'a teacher who is not the curator cannot change hours');
select tests.authenticate_as('zavuch');
select results_eq($$ select count(*)::int from public.confirm_attendance('20000000-0000-4000-a000-000000000003') $$, array[2],
                  'the curator confirms the remaining attended students');
select results_eq($$ select count(*)::int from public.confirm_attendance('20000000-0000-4000-a000-000000000003') $$, array[0],
                  'confirmation is idempotent');
select tests.authenticate_as('s3');
select results_eq($$ select count(*)::int from public.certificates where recipient_id = auth.uid() and kind = 'volunteer_hours' $$,
                  array[1], 'certificate issued automatically (FLOW3, F4.1)');
select * from finish();
rollback;
