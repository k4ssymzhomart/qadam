-- P2 §9.1 · Δ2 companion (docs/03 §6.7): institution card before onboarding, invite revocation, C8 [ROLE4, ROLE3]
begin;
select plan(12);
select tests.clear_authentication();
select throws_ok($$ select public.check_committee_invite('KOM-DEMO-0001') $$, '42501', null, 'guests cannot probe invite codes');

select tests.authenticate_as('stranger');
select is(public.check_committee_invite('kom-demo-0001'), 'Demo University', 'a valid code names the institution, in any case');
select is(public.check_committee_invite('KOM-ZZZZ-ZZZZ'), null, 'an unknown code answers null');
select tests.authenticate_as('aru');
select throws_ok($$ select public.check_committee_invite('KOM-DEMO-0001') $$, 'P0001', 'already_onboarded', 'only before onboarding');

-- Revocation: admin only
select tests.authenticate_as('teacher');
select throws_ok($$ select public.revoke_committee_invite('00000000-0000-4000-a000-000000000301') $$, '42501', null,
                 'a teacher cannot revoke an invite');
select tests.authenticate_as('admin');
select lives_ok($$ select public.revoke_committee_invite('00000000-0000-4000-a000-000000000301') $$, 'the admin revokes it');
select tests.authenticate_as('stranger');
select is(public.check_committee_invite('KOM-DEMO-0001'), null, 'a revoked code answers null');
select throws_ok($$ select public.complete_onboarding('committee', 'Асель', 'Нурланова', p_invite_code => 'KOM-DEMO-0001',
                                                      p_accept_terms => true) $$, 'P0001', 'invite_invalid', 'and opens no seat');

-- A new invite, used once, stores the position (C8)
select tests.authenticate_as('admin');
select set_config('t.code', public.create_committee_invite('Test University', 1, 7), true);
select tests.authenticate_as('stranger');
select lives_ok($$ select public.complete_onboarding('committee', 'Асель', 'Нурланова', p_invite_code => current_setting('t.code'),
                                                     p_staff_title => 'Секретарь приёмной комиссии', p_accept_terms => true) $$,
                'a committee member joins with the new code');
select tests.authenticate_as_service_role();
select is((select position from public.committee_members where user_id = '10000000-0000-4000-a000-000000000014'),
          'Секретарь приёмной комиссии', 'the optional position is stored');
select is((select used_count from public.committee_invites where institution_name = 'Test University'), 1, 'one use is counted');

-- A school without a school_admin: every admin hears about the teacher, by display name (C8, docs/01 §10.3)
insert into public.schools (id, slug, name_ru, name_kk, name_en, city)
values ('00000000-0000-4000-a000-000000000009', 'no-deputy', 'Школа без завуча', 'Завучсыз мектеп', 'No deputy school', 'Астана');
select tests.create_supabase_user('lone_teacher');
select tests.authenticate_as('lone_teacher');
select public.complete_onboarding('teacher', 'Марат', 'Оспанов', p_school_id => '00000000-0000-4000-a000-000000000009',
                                  p_display_name => 'Марат ағай', p_accept_terms => true);
select tests.authenticate_as('admin');
select results_eq(
  $$ select link, payload ->> 'name' from public.notifications
     where user_id = auth.uid() and kind = 'teacher.verification_requested'
       and payload ->> 'user_id' = tests.get_supabase_uid('lone_teacher')::text $$,
  $$ values ('/admin'::text, 'Марат ағай'::text) $$, 'the admin gets the request when the school has no school_admin');
select * from finish();
rollback;
