-- P2 §9.1 · one assertion per denied cell with student data (docs/03 §19.3 item 4) [N8, N9, N5, N7]
begin;
select plan(39);

-- N7: passwords live only in Supabase Auth. Checked first, as the owner: information_schema hides columns the role cannot use.
select is((select count(*)::int from information_schema.columns where table_schema in ('public', 'private') and column_name ilike '%password%'), 0,
          'no password column in public or private');
select cmp_ok((select count(*)::int from information_schema.columns where table_schema = 'private'), '>', 0, 'and the private tables were visible to that check');

-- Guest: no privilege at all on the identity tables
select tests.clear_authentication();
select throws_ok($$ select * from public.committee_invites $$, '42501', null, 'guest: committee_invites');
select throws_ok($$ select * from public.committee_members $$, '42501', null, 'guest: committee_members');
select throws_ok($$ select * from public.coordinator_grants $$, '42501', null, 'guest: coordinator_grants');
select throws_ok($$ select * from public.audit_log $$, '42501', null, 'guest: audit_log');

-- Student
select tests.authenticate_as('dana');
select is((select count(*)::int from public.committee_invites), 0, 'student: no invites');
select is((select count(*)::int from public.committee_members), 0, 'student: no committee members');
select is((select count(*)::int from public.coordinator_grants), 0, 'student: nobody else''s grants');
select is((select count(*)::int from public.audit_log), 0, 'student: no audit log');
with u as (update public.profiles set interests = array['x'] where id = '10000000-0000-4000-a000-000000000005' returning 1)
select is(count(*)::int, 0, 'dana updates 0 rows of aru''s profile') from u;
select throws_ok($$ update public.profiles set school_id = null where id = auth.uid() $$, '42501', null, 'student: own school_id');
select throws_ok($$ update public.profiles set school_verified_at = now() where id = auth.uid() $$, '42501', null, 'student: own school_verified_at');
select throws_ok($$ update public.profiles set onboarded_at = null where id = auth.uid() $$, '42501', null, 'student: own onboarded_at');
select throws_ok($$ update public.profile_private set deletion_requested_at = now() where user_id = auth.uid() $$, '42501', null, 'student: deletion_requested_at');
select throws_ok($$ update public.profile_private set membership_declined_at = null where user_id = auth.uid() $$, '42501', null, 'student: membership_declined_at');
select throws_ok($$ update public.profile_private set consent_requested_at = null where user_id = auth.uid() $$, '42501', null, 'student: consent_requested_at');
select throws_ok($$ update public.profile_private set school_admin_requested_at = now() where user_id = auth.uid() $$, '42501', null, 'student: school_admin_requested_at');
select throws_ok($$ update public.profile_private set signup_campaign_id = null where user_id = auth.uid() $$, '42501', null, 'student: signup_campaign_id');
select throws_ok($$ update public.profile_private set email = 'x@example.test' where user_id = auth.uid() $$, '42501', null, 'student: email mirror');
select throws_ok($$ update public.profile_private set pseudonym = 'star-9' where user_id = auth.uid() $$, '23505', null, 'a taken pseudonym, in any case');
select lives_ok($$ update public.profile_private set pseudonym = 'GreenHouse2', author_display_default = 'pseudonym' where user_id = auth.uid() $$,
                'her own pseudonym and signature');

-- Coordinator (a student with grants)
select tests.authenticate_as('timur');
select is((select count(*)::int from public.coordinator_grants), 2, 'coordinator: exactly the own grants');

-- Verified teacher
select tests.authenticate_as('teacher');
select is((select count(*)::int from public.coordinator_grants), 6, 'teacher: the grants of the school');
select is((select count(*)::int from public.audit_log), 0, 'teacher: no audit log');
select is((select count(*)::int from public.committee_invites), 0, 'teacher: no invites');
select lives_ok($$ update public.profiles set subjects = array['biology'], display_name = 'Гульнара апай' where id = auth.uid() $$,
                'teacher: own subjects and display name');
select throws_ok($$ update public.profiles set teacher_status = 'verified' where id = auth.uid() $$, '42501', null, 'teacher: own teacher_status');

-- Pending teacher
select tests.authenticate_as('teacher_pending');
select is((select count(*)::int from public.profile_private where user_id <> auth.uid()), 0, 'pending teacher: nobody else''s PII');
select is((select count(*)::int from public.coordinator_grants), 0, 'pending teacher: no grants');
select throws_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000008', true) $$, '42501', null,
                 'pending teacher: cannot confirm students');

-- School admin
select tests.authenticate_as('zavuch');
select cmp_ok((select count(*)::int from public.audit_log), '>', 0, 'school_admin: the audit log of the school');
select is((select count(*)::int from public.audit_log where school_id is distinct from '00000000-0000-4000-a000-000000000001'), 0,
          'school_admin: and of no other school');
select is((select count(*)::int from public.committee_invites), 0, 'school_admin: no invites');

-- Committee
select tests.authenticate_as('committee');
select is((select count(*)::int from public.coordinator_grants), 0, 'committee: no grants');
select results_eq($$ select user_id from public.committee_members $$, $$ values ('10000000-0000-4000-a000-000000000013'::uuid) $$,
                  'committee: the own seat only');
select is((select count(*)::int from public.committee_invites), 0, 'committee: no invites');
select throws_ok($$ select public.set_student_grade('10000000-0000-4000-a000-000000000005', 10::smallint) $$, '42501', null,
                 'committee: cannot change a grade');

-- Admin
select tests.authenticate_as('admin');
select is((select count(*)::int from public.committee_invites), 1, 'admin: the seeded invite');

select * from finish();
rollback;
