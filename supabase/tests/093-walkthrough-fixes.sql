-- P2 walkthrough fixes (20261224000100): names of committee members and admins, renewed grants, the admin's account
begin;
select plan(12);

-- 1. P2-S18: the name others see follows the legal name
select tests.authenticate_as('committee');
update public.profile_private set first_name = 'Мадина', last_name = 'Новая' where user_id = auth.uid();
select is((select display_name from public.profiles where id = auth.uid()), 'Мадина Новая', 'committee: the display name follows');
update public.profile_private set last_name = repeat('я', 60) where user_id = auth.uid();
select is((select char_length(display_name) from public.profiles where id = auth.uid()), 60, 'committee: cut to the column''s 60 characters');
select tests.authenticate_as('admin');
update public.profile_private set first_name = 'Асель' where user_id = auth.uid();
select is((select display_name from public.profiles where id = auth.uid()), 'Асель Admin', 'admin: the same');
select tests.authenticate_as('teacher');
select set_config('t.teacher', (select display_name from public.profiles where id = auth.uid()), true);
update public.profile_private set first_name = 'Гаухар' where user_id = auth.uid();
select is((select display_name from public.profiles where id = auth.uid()), current_setting('t.teacher'), 'teacher: keeps the chosen form of address');
select tests.authenticate_as('aru');
update public.profile_private set first_name = 'Айым' where user_id = auth.uid();
select matches((select display_name from public.profiles where id = auth.uid()), '^Айым .\.$', 'student: still first name and initial');

-- 2. A renewed grant is news again; a changed date on a live one is not
select tests.authenticate_as('zavuch');
create temp table told (step text, n int) on commit drop;
grant all on told to authenticated, service_role;
select set_config('t.grant', public.grant_coordinator('10000000-0000-4000-a000-000000000005', 'school',
                                                      '00000000-0000-4000-a000-000000000001', now() + interval '1 day')::text, true);
select tests.authenticate_as_service_role();
insert into told select 'first', count(*) from public.notifications
  where user_id = '10000000-0000-4000-a000-000000000005' and kind = 'coordinator.granted';
select tests.authenticate_as('zavuch');
select is(public.grant_coordinator('10000000-0000-4000-a000-000000000005', 'school', '00000000-0000-4000-a000-000000000001',
                                   now() + interval '2 days')::text, current_setting('t.grant'), 'a longer live grant is the same grant');
select tests.authenticate_as_service_role();
select is((select count(*)::int from public.notifications where user_id = '10000000-0000-4000-a000-000000000005' and kind = 'coordinator.granted'),
          (select n from told where step = 'first'), 'and tells the student nothing new');
update public.coordinator_grants set expires_at = now() - interval '1 day' where id = current_setting('t.grant')::uuid;
select tests.authenticate_as('zavuch');
select is(public.grant_coordinator('10000000-0000-4000-a000-000000000005', 'school', '00000000-0000-4000-a000-000000000001',
                                   now() + interval '30 days')::text, current_setting('t.grant'), 'a grant that had run out is renewed');
select tests.authenticate_as_service_role();
select is((select count(*)::int from public.notifications where user_id = '10000000-0000-4000-a000-000000000005' and kind = 'coordinator.granted'),
          (select n + 1 from told where step = 'first'), 'and the student is told');

-- 3. The platform admin's own account
select tests.authenticate_as('admin');
select throws_ok($$ select public.request_account_deletion() $$, '42501', 'forbidden', 'admin: no self-service deletion');
select is((select deletion_requested_at from public.profile_private where user_id = auth.uid()), null, 'and nothing is flagged');
select tests.authenticate_as('aru');
select isnt(public.request_account_deletion(), null, 'a student still can');
select * from finish();
rollback;
