-- P2 §9.1 · Δ2 (docs/03 §6.7): join code, grade, consent, teacher request, «Не наш ученик» [N9, N5, ROLE2, ROLE3; R26, R28, R29]
begin;
select plan(35);
-- 1. join code (erasyl: grade 7, onboarded, unverified)
select tests.authenticate_as('erasyl');
select is(public.submit_school_join_code('WRONG1'), false, 'a wrong code returns false');
select is(public.submit_school_join_code(' binom1 '), true, 'the seed code BINOM1 verifies; case and spaces ignored');
select is((select school_verified_via from public.profiles where id = auth.uid()), 'join_code', 'verified via join_code');
select throws_ok($$ select public.submit_school_join_code('BINOM1') $$, 'P0001', 'already_verified', 'second call');
select tests.authenticate_as('dana');
select throws_ok($$ select public.submit_school_join_code('BINOM1') $$, 'P0001', 'already_verified', 'verified student');
-- 2. shared limiter: 10 attempts per hour
select tests.authenticate_as_service_role();
select tests.create_supabase_user('unver1');
select tests.authenticate_as('unver1');
select lives_ok($$ select public.complete_onboarding('student', 'Тест', 'Ученик',
  p_school_id => '00000000-0000-4000-a000-000000000001', p_grade => 8::smallint, p_accept_terms => true) $$, 'onboard without a code');
select is((select count(*)::int from (select public.submit_school_join_code('WRONG1') as ok from generate_series(1, 9)) s
           where not s.ok), 9, 'nine more wrong codes answer false');
select throws_ok($$ select public.submit_school_join_code('WRONG1') $$, 'PT429', 'rate_limited', 'the 11th attempt is rate limited');
-- 3. grade (R26) and avatar_path (R29)
select tests.authenticate_as('erasyl');
select throws_ok($$ update public.profiles set grade = 8 where id = auth.uid() $$, '42501', null, 'students cannot change their grade');
select throws_ok($$ update public.profiles set avatar_path = auth.uid()::text || '/a.png' where id = auth.uid() $$, '42501', null, 'avatar_path is closed');
select tests.authenticate_as('dana');
select throws_ok($$ select public.set_student_grade('10000000-0000-4000-a000-000000000005', 8::smallint) $$, '42501', null, 'a student cannot set grades');
select tests.authenticate_as('teacher');
select is(public.set_student_grade('10000000-0000-4000-a000-000000000005', 8::smallint), 8::smallint, 'teacher moves aru to grade 8');
select is(public.set_student_grade('10000000-0000-4000-a000-000000000005', 8::smallint), 8::smallint, 'idempotent');
select is((select committee_visible from public.profiles where id = '10000000-0000-4000-a000-000000000005'), false, 'below 9: visibility off');
select throws_ok($$ select public.set_student_grade('10000000-0000-4000-a000-000000000005', 13::smallint) $$, '22023', 'invalid_input', 'grades 1–12');
select tests.authenticate_as('aru');
select throws_ok($$ select public.set_committee_visibility(true) $$, 'P0001', 'grade_too_low', 'opt-in below grade 9');
-- 4. consent: school_admin or admin only (R28)
select tests.authenticate_as('teacher');
select throws_ok($$ select public.record_guardian_consent('10000000-0000-4000-a000-000000000007', true) $$, '42501', null, 'plain teacher denied');
select tests.authenticate_as('teacher_pending');
select throws_ok($$ select public.record_guardian_consent('10000000-0000-4000-a000-000000000007', true) $$, '42501', null, 'pending teacher denied');
select tests.authenticate_as('zavuch');
select is(public.record_guardian_consent('10000000-0000-4000-a000-000000000007', true, 'school_form', 'Омарова А.'), true, 'school_admin records');
select tests.authenticate_as('dana');
select is((select count(*)::int from public.notifications where user_id = auth.uid() and kind = 'consent.recorded'), 1, 'student notified');
select is(public.set_committee_visibility(true), true, 'dana (grade 11) can now opt in');
-- 5. consent request
select tests.authenticate_as('s1');
select isnt(public.request_guardian_consent(), null, 'student asks the school');
select throws_ok($$ select public.request_guardian_consent() $$, 'PT429', 'rate_limited', 'once per 7 days');
-- 6. teacher onboarding and the «Завуч» request
select tests.authenticate_as_service_role();
select tests.create_supabase_user('gulnara2');
select tests.authenticate_as('gulnara2');
select is((public.complete_onboarding('teacher', 'Гүлнара', 'Ахметова', p_school_id => '00000000-0000-4000-a000-000000000001',
  p_display_name => 'Гүлнара апай', p_subjects => array['biology', 'Biology', 'chemistry'], p_request_school_admin => true,
  p_accept_terms => true)).display_name, 'Гүлнара апай', 'display name as students address her');
select is((select subjects from public.profiles where id = auth.uid()), array['biology', 'chemistry'], 'subjects normalised');
select isnt((select school_admin_requested_at from public.profile_private where user_id = auth.uid()), null, 'request recorded');
select is((select teacher_status::text from public.profiles where id = auth.uid()), 'pending', 'pending');
select tests.authenticate_as('admin');
select is(public.set_user_role(tests.get_supabase_uid('gulnara2'), 'teacher')::text, 'teacher', 'admin declines the request');
select is((select school_admin_requested_at from public.profile_private where user_id = tests.get_supabase_uid('gulnara2')), null, 'request cleared');
select is(private.can_upload_avatar(), false, 'avatar uploads dormant for admin too');
-- 7. «Не наш ученик»
select tests.authenticate_as('teacher');
select is(public.verify_student_membership(tests.get_supabase_uid('unver1'), false), false, 'staff decline');
select isnt((select membership_declined_at from public.profile_private where user_id = tests.get_supabase_uid('unver1')), null, 'decline stored');
select is(public.verify_student_membership(tests.get_supabase_uid('unver1'), true), true, 'later verification');
select is((select membership_declined_at from public.profile_private where user_id = tests.get_supabase_uid('unver1')), null, 'clears the decline');
select tests.authenticate_as_service_role();
select is((select count(*)::int from public.audit_log where action in ('membership.decline', 'profile.grade')
           and target_id in (tests.get_supabase_uid('unver1')::text, '10000000-0000-4000-a000-000000000005')), 2,
          'one decline row and one grade row (the idempotent call wrote none)');
select * from finish();
rollback;
