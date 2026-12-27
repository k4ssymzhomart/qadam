-- P7 gap fills G1 to G10 (PROGRESS.md › P7 › Decisions): who gets a hackathon certificate, who reads the parent's contact, who sees
-- when somebody was here last, when the showcase calls a registration open, what a corrected certificate keeps, that a replaced one
-- stays revoked, that a team keeps its name once the hackathon has begun, that a double tap gives one award, that a certificate never
-- comes back beside other hours, and that a cover lies in the folder of its own work.
begin;
select plan(75);

-- G1. «Smart Astana» (timur leads, aru, s1) hands in its work; a team of another school takes part as well.
select tests.authenticate_as('timur');
select lives_ok($$ select public.submit_hackathon_materials('40000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001',
                   '50000000-0000-4000-a000-000000000006') $$, 'the team hands in its work');
select tests.create_supabase_user('guest_lead', 'guest-lead@example.test');
select tests.create_supabase_user('guest_left', 'guest-left@example.test');
reset role;
insert into public.schools (id, slug, name_ru, name_kk, name_en, city) values
  ('00000000-0000-4000-a000-0000000000b1', 'second', 'Вторая школа', 'Екінші мектеп', 'Second School', 'Астана');
insert into public.partners (id, slug, name_ru, name_kk, name_en, kind, is_active) values
  ('00000000-0000-4000-a000-0000000000b2', 'second', 'Вторая школа', 'Екінші мектеп', 'Second School', 'school', true);
update public.profiles set role = 'student', school_id = '00000000-0000-4000-a000-0000000000b1', grade = 10, onboarded_at = now(),
  school_verified_at = now(), school_verified_via = 'staff' where id = tests.get_supabase_uid('guest_lead');
update public.profiles set role = 'student', school_id = '00000000-0000-4000-a000-0000000000b1', grade = 10, onboarded_at = now()
  where id = tests.get_supabase_uid('guest_left');
insert into public.teams (id, school_id, owner_id, name, description)
  values ('30000000-0000-4000-a000-0000000000b1', '00000000-0000-4000-a000-0000000000b1', tests.get_supabase_uid('guest_lead'),
          'Гости', 'Команда другой школы');
insert into public.team_members (team_id, user_id, role_title)
  values ('30000000-0000-4000-a000-0000000000b1', tests.get_supabase_uid('guest_left'), 'дизайнер');
insert into public.hackathon_teams (hackathon_id, team_id, submitted_at)
  values ('40000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-0000000000b1', now());
select tests.authenticate_as('teacher');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000005', false) $$, 'the school removes aru («Не наш ученик»)');
select public.set_hackathon_status('40000000-0000-4000-a000-000000000001', 'in_progress');
select public.set_hackathon_status('40000000-0000-4000-a000-000000000001', 'judging');
select tests.authenticate_as_service_role();
select set_config('t.aru_news', (select count(*) from public.notifications where user_id = '10000000-0000-4000-a000-000000000005')::text, true);
select tests.authenticate_as('zavuch');
select results_eq($$ select (public.finish_hackathon('40000000-0000-4000-a000-000000000001',
                     '{"1": "30000000-0000-4000-a000-000000000001", "2": "30000000-0000-4000-a000-0000000000b1"}') ->> 'issued')::int $$,
                  array[6], 'three confirmed members get a hackathon and an award certificate each');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int from public.certificates where hackathon_id = '40000000-0000-4000-a000-000000000001'
                     and recipient_id = '10000000-0000-4000-a000-000000000005' $$, array[0], 'the removed account gets none (G1)');
select results_eq($$ select count(*)::int - current_setting('t.aru_news')::int from public.notifications
                     where user_id = '10000000-0000-4000-a000-000000000005' $$, array[0], '… and hears nothing');
select results_eq($$ select count(*)::int from public.certificates where hackathon_id = '40000000-0000-4000-a000-000000000001'
                     and recipient_id = (select tests.get_supabase_uid('guest_left')) $$, array[0],
                  'nor does a member whom the other school has not confirmed');
select results_eq($$ select kind::text from public.certificates where hackathon_id = '40000000-0000-4000-a000-000000000001'
                     and recipient_id = (select tests.get_supabase_uid('guest_lead')) order by 1 $$, array['award', 'hackathon'],
                  'a confirmed guest of another school gets both');
select results_eq($$ select kind::text from public.certificates where hackathon_id = '40000000-0000-4000-a000-000000000001'
                     and recipient_id = '10000000-0000-4000-a000-000000000015' order by 1 $$, array['award', 'hackathon'], 'so does s1');
-- Confirmed again later: the repeat issues what was held back, and only that
select tests.authenticate_as('teacher');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000005', true) $$, 'the school confirms aru again');
select results_eq($$ select (public.finish_hackathon('40000000-0000-4000-a000-000000000001',
                     '{"1": "30000000-0000-4000-a000-000000000001", "2": "30000000-0000-4000-a000-0000000000b1"}') ->> 'issued')::int $$,
                  array[2], 'a repeat with the same places brings aru''s two certificates');

-- G2. The parent's name and contact (aru's are in the seed)
select tests.clear_authentication();
select throws_ok($$ select * from public.student_guardian('10000000-0000-4000-a000-000000000005') $$, '42501', null, 'guest: no');
select tests.authenticate_as('teacher');
select throws_ok($$ select guardian_name from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$, '42501', null,
                 'teacher: the parent''s name is not readable');
select throws_ok($$ select guardian_contact from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$, '42501', null,
                 'teacher: nor the contact');
select results_eq($$ select count(*)::int from public.student_guardian('10000000-0000-4000-a000-000000000005') $$, array[0],
                  'teacher: nothing through the function');
select results_eq($$ select (guardian_consent_at is not null) from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array[true], '… but still sees that the consent is there');
select tests.authenticate_as('zavuch');
select results_eq($$ select guardian_name || ' ' || guardian_contact from public.student_guardian('10000000-0000-4000-a000-000000000005') $$,
                  array['Сейткали Г. +77010000000'], 'the school_admin reads both');
select results_eq($$ select count(*)::int from public.student_guardian((select tests.get_supabase_uid('guest_lead'))) $$, array[0],
                  '… of students of the own school only');
select results_eq($$ select count(*)::int from public.student_guardian('10000000-0000-4000-a000-000000000003') $$, array[0], '… not of staff');
select results_eq($$ select count(*)::int from public.student_guardian(null) $$, array[0], '… and nothing for no one');
select tests.authenticate_as('admin');
select results_eq($$ select count(*)::int from public.student_guardian('10000000-0000-4000-a000-000000000005') $$, array[1], 'admin reads them');
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int from public.student_guardian('10000000-0000-4000-a000-000000000005') $$, array[0], 'committee: nothing');
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int from public.student_guardian('10000000-0000-4000-a000-000000000005') $$, array[0], 'a schoolmate: nothing');
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from public.student_guardian('10000000-0000-4000-a000-000000000005') $$, array[0],
                  'the student: not through this function …');
select results_eq($$ select public.export_my_data() -> 'private' ->> 'guardian_name' $$, array['Сейткали Г.'], '… but in the own data export');
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.record_guardian_consent('10000000-0000-4000-a000-000000000005', true, 'school_form', 'Сейткали Г.', '+77010000001') $$,
                'recording the consent still works');
select results_eq($$ select guardian_contact from public.student_guardian('10000000-0000-4000-a000-000000000005') $$, array['+77010000001'],
                  '… and shows the new contact');

-- G3. When somebody was here last
select tests.authenticate_as('dana');
select throws_ok($$ select last_active_on from public.profiles where id = '10000000-0000-4000-a000-000000000005' $$, '42501', null,
                 'a schoolmate does not read when aru was here last');
select throws_ok($$ select updated_at from public.profiles where id = '10000000-0000-4000-a000-000000000005' $$, '42501', null,
                 '… nor when the profile changed');
select results_eq($$ select grade::int from public.profiles where id = '10000000-0000-4000-a000-000000000005' $$, array[9], '… but still the card');
select tests.authenticate_as('teacher');
select throws_ok($$ select last_active_on from public.profiles where id = '10000000-0000-4000-a000-000000000005' $$, '42501', null,
                 'nor does a teacher');
select lives_ok($$ select id, role, school_id, grade, display_name, staff_title, teacher_status, teacher_status_changed_at, committee_visible,
                          onboarded_at, created_at from public.profiles $$, '… who still reads the cards of the school');
select tests.authenticate_as('aru');
select lives_ok($$ update public.profiles set bio = 'Люблю физику' where id = auth.uid() $$, 'the own card can still be changed');
select ok(public.export_my_data() -> 'profile' ? 'last_active_on', 'the own data export still says it');

-- G4. The showcase and the registration window (docs/01 §7.8: «Регистрация открыта» only while it is)
select tests.authenticate_as_service_role();
insert into public.hackathons (id, school_id, title, description, status, visibility, starts_at, ends_at, registration_opens_at, registration_closes_at)
select ('40000000-0000-4000-a000-0000000000c' || n)::uuid, '00000000-0000-4000-a000-000000000001', 'Окно ' || n, 'Описание', s::public.hackathon_status,
       'public', now() + interval '10 days', now() + interval '11 days', o, c
from (values (1, 'registration_open', now() + interval '1 day', now() + interval '2 days'),
             (2, 'registration_open', now() - interval '1 day', now() + interval '1 day'),
             (3, 'registration_open', now() - interval '2 days', now() - interval '1 day'),
             (4, 'registration_open', null, null),
             (5, 'in_progress', now() - interval '2 days', now() - interval '1 day')) v (n, s, o, c);
select tests.clear_authentication();
select results_eq($$ select right(title, 1) || ' ' || status::text from public.showcase_hackathons(50) where title like 'Окно _' order by 1 $$,
                  array['1 announced', '2 registration_open', '3 announced', '4 registration_open', '5 in_progress'],
                  'the showcase calls a registration open only inside its window');

-- G5. A corrected certificate of a defence keeps the day of the defence
select tests.authenticate_as('teacher');
select set_config('t.defence', (select certificate_codes[1] from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 4::smallint,
                   null, true, (now() at time zone 'Asia/Almaty')::date - 1)), true);
select tests.authenticate_as('zavuch');
select set_config('t.corrected', public.reissue_certificate(current_setting('t.defence'), 'Опечатка в названии', null, 'Шум на школьных переменах'), true);
select results_eq($$ select snapshot ->> 'defended_on', title from public.certificates where code = current_setting('t.corrected') $$,
                  $$ values (((now() at time zone 'Asia/Almaty')::date - 1)::text, 'Шум на школьных переменах') $$, 'the correction keeps the day of the defence');
select set_config('t.corrected2', public.reissue_certificate(current_setting('t.corrected'), 'Ещё одна опечатка'), true);
select results_eq($$ select snapshot ->> 'defended_on' from public.certificates where code = current_setting('t.corrected2') $$,
                  array[((now() at time zone 'Asia/Almaty')::date - 1)::text], '… also the second one');
select set_config('t.hours', (select code from public.certificates where recipient_id = '10000000-0000-4000-a000-000000000005'
                   and kind = 'volunteer_hours' and status = 'issued' limit 1), true);
select set_config('t.hours2', public.reissue_certificate(current_setting('t.hours'), 'Неверные часы', 3), true);
select ok(not (select snapshot ?| array['place', 'defended_on'] from public.certificates where code = current_setting('t.hours2')),
          'a certificate for hours gets neither a place nor a defence');

-- G6. A replaced certificate stays revoked, and a certificate is revoked once
select throws_ok($$ select public.revoke_certificate(current_setting('t.hours'), null, true) $$, 'P0001', 'invalid_transition',
                 'the replaced one never becomes valid beside its successor');
select throws_ok($$ select public.revoke_certificate(current_setting('t.hours'), 'Другая причина') $$, 'P0001', 'invalid_transition',
                 '… and nobody writes over its reason');
select throws_ok($$ select public.revoke_certificate(current_setting('t.hours2'), null, true) $$, 'P0001', 'invalid_transition',
                 'what is valid cannot be restored');
select results_eq($$ select public.revoke_certificate(current_setting('t.hours2'), 'Выдана по ошибке')::text $$, array['revoked'], 'an ordinary one is revoked');
select results_eq($$ select public.revoke_certificate(current_setting('t.hours2'), null, true)::text $$, array['issued'], '… and restored');
select tests.clear_authentication();
select results_eq($$ select status::text, hours from public.verify_certificate(current_setting('t.hours'))
                     union all select status::text, hours from public.verify_certificate(current_setting('t.hours2')) $$,
                  $$ values ('revoked', 2::numeric), ('issued', 3::numeric) $$, 'a guest finds exactly one valid certificate');

-- G7. The hackathon of the seed is finished by now (G1): the names on its places stay
select tests.authenticate_as('timur');
select throws_ok($$ update public.teams set name = 'Звоните по телефону' where id = '30000000-0000-4000-a000-000000000001' $$, 'P0001', 'team_frozen',
                 'a lead no longer renames a team whose hackathon has begun');
select lives_ok($$ update public.teams set is_recruiting = false where id = '30000000-0000-4000-a000-000000000001' $$, '… but still changes the rest');
select tests.authenticate_as('dana');
select lives_ok($$ update public.teams set name = 'Eco Coders 2' where id = '30000000-0000-4000-a000-000000000002' $$, 'a team outside a hackathon keeps its freedom');
select results_eq($$ select name from public.teams where id = '30000000-0000-4000-a000-000000000002' $$, array['Eco Coders 2'], '… and gets the new name');
-- G8. The same award twice within two minutes is one award
select tests.authenticate_as('teacher');
select set_config('t.award', public.issue_award_certificate(tests.get_supabase_uid('dana'), ' За помощь школе '), true);
select results_eq($$ select public.issue_award_certificate(tests.get_supabase_uid('dana'), 'За помощь школе') $$, $$ select current_setting('t.award') $$,
                  'a second tap gets the code of the first award');
select isnt(public.issue_award_certificate(tests.get_supabase_uid('dana'), 'За порядок'), current_setting('t.award'), 'another title is another award');
select isnt(public.issue_award_certificate(tests.get_supabase_uid('timur'), 'За помощь школе'), current_setting('t.award'), '… and another student');
select tests.authenticate_as('zavuch');
select isnt(public.issue_award_certificate(tests.get_supabase_uid('dana'), 'За помощь школе'), current_setting('t.award'), 'two teachers may give the same');
reset role;
select is((select count(*)::int from public.certificates where kind = 'award' and title = 'За помощь школе'
            and recipient_id = tests.get_supabase_uid('dana')), 2, 'three taps of two teachers made one award of each');
update public.certificates set issued_at = now() - interval '3 minutes' where code = current_setting('t.award');
select tests.authenticate_as('teacher');
select isnt(public.issue_award_certificate(tests.get_supabase_uid('dana'), 'За помощь школе'), current_setting('t.award'), 'later the same award may be given again');
select tests.authenticate_as('timur');
select throws_ok($$ select public.issue_award_certificate(tests.get_supabase_uid('dana'), 'За помощь школе') $$, '42501', null, 'a student still gives none');

-- G9. Revoked, then the hours corrected: the old certificate does not come back beside another number, a corrected one takes its place.
-- aru holds 3 hours for «Сбор макулатуры» by now (t.hours2, of G5 and G6).
reset role;
select set_config('t.signup', (select signup_id::text from public.certificates where code = current_setting('t.hours2')), true);
create function pg_temp.booked() returns numeric language sql as $$
  select sum(h.hours) from public.hours_ledger h join public.initiative_signups s on s.initiative_id = h.initiative_id and s.user_id = h.user_id
  where s.id = current_setting('t.signup')::uuid $$;
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.revoke_certificate(current_setting('t.hours2'), 'Часы указаны неверно') $$, 'the certificate over 3 hours is revoked');
select lives_ok($$ select public.adjust_hours(current_setting('t.signup')::uuid, 1, 'Был один час') $$, '… and the hours are corrected to 1');
reset role;
update public.certificates set revoked_at = now() - interval '2 days' where code = current_setting('t.hours2');
select tests.authenticate_as('zavuch');
select throws_ok($$ select public.revoke_certificate(current_setting('t.hours2'), null, true) $$, 'P0001', 'invalid_transition',
                 'the paper that says 3 hours does not become valid again');
select tests.authenticate_as('admin');
select throws_ok($$ select public.revoke_certificate(current_setting('t.hours2'), null, true) $$, 'P0001', 'invalid_transition', '… for the admin neither');
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.adjust_hours(current_setting('t.signup')::uuid, 3, 'Всё же три') $$, 'with the old hours booked again …');
select results_eq($$ select public.revoke_certificate(current_setting('t.hours2'), null, true)::text $$, array['issued'], '… it may come back');
select public.revoke_certificate(current_setting('t.hours2'), 'Часы указаны неверно');
select public.adjust_hours(current_setting('t.signup')::uuid, 1, 'Был один час');
reset role;
update public.certificates set revoked_at = now() - interval '2 days' where code = current_setting('t.hours2');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.reissue_certificate(current_setting('t.hours2'), 'Часы указаны неверно') $$, '42501', null, 'a teacher corrects no certificate');
select tests.authenticate_as('zavuch');
select set_config('t.hours3', public.reissue_certificate(current_setting('t.hours2'), 'Часы указаны неверно'), true);
select tests.clear_authentication();
select results_eq($$ select status::text, hours, revoked_at < now() - interval '1 day' from public.verify_certificate(current_setting('t.hours2'))
                     union all select status::text, hours, null from public.verify_certificate(current_setting('t.hours3')) $$,
                  $$ values ('revoked', 3::numeric, true), ('issued', 1::numeric, null) $$,
                  'the revoked one is corrected directly: the new code says 1 hour, the old one the day of its revocation');
reset role;
select is(pg_temp.booked(), 1::numeric, 'nothing is booked twice');
select is((select hours from public.initiative_signups where id = current_setting('t.signup')::uuid), 1::numeric, 'the list says the same');
select tests.authenticate_as('zavuch');
select throws_ok($$ select public.reissue_certificate(current_setting('t.hours2'), 'Ещё раз') $$, 'P0001', 'invalid_transition', 'it is replaced once');
select throws_ok($$ select public.revoke_certificate(current_setting('t.hours2'), null, true) $$, 'P0001', 'invalid_transition', '… and stays revoked');
select public.revoke_certificate(current_setting('t.hours3'), 'Не приходила');
select public.adjust_hours(current_setting('t.signup')::uuid, 0, 'Не приходила');
select throws_ok($$ select public.revoke_certificate(current_setting('t.hours3'), null, true) $$, 'P0001', 'invalid_transition', 'the same after a correction to 0');
reset role;
update public.certificates set issued_at = now() - interval '8 days' where code = current_setting('t.hours3');
select tests.authenticate_as('zavuch');
select throws_ok($$ select public.reissue_certificate(current_setting('t.hours3'), 'Не приходила') $$, 'P0001', 'correction_window_closed',
                 'after a week the school corrects no revoked one either');
select tests.authenticate_as('admin');
select set_config('t.hours4', public.reissue_certificate(current_setting('t.hours3'), 'Не приходила'), true);
select results_eq($$ select kind::text, hours from public.verify_certificate(current_setting('t.hours4')) $$, $$ values ('participation', null::numeric) $$,
                  'the admin does, and without hours it is one of participation');
select tests.authenticate_as('teacher');
select lives_ok($$ select public.revoke_certificate(public.issue_award_certificate(tests.get_supabase_uid('dana'), 'За смелость'), 'Ошибка') $$, 'an award knows no hours');
select tests.authenticate_as('zavuch');
select results_eq($$ select public.revoke_certificate((select code from public.certificates where title = 'За смелость'), null, true)::text $$, array['issued'],
                  '… and comes back as before');

-- G10. The nightly deletion removes a cover with the secret key: it can only be a file of the work itself
select tests.authenticate_as('dana');
select throws_ok($$ insert into public.works (type, title, cover_path) values ('project', 'Чужая обложка', '50000000-0000-4000-a000-000000000001/report.pdf') $$,
                 '23514', null, 'a new work cannot name a file of another one as its cover');
select lives_ok($$ insert into public.works (type, title) values ('project', 'Своя обложка') $$, '… without a cover it can be made');
select throws_ok($$ update public.works set cover_path = '50000000-0000-4000-a000-000000000001/report.pdf' where title = 'Своя обложка' $$, '23514', null,
                 '… and takes no foreign one later');
select lives_ok($$ update public.works set cover_path = id || '/cover.jpg' where title = 'Своя обложка' $$, '… but its own');
select * from finish();
rollback;
