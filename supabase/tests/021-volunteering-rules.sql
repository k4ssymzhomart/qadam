-- P3 §9.2 · Δ3 volunteering rules and gaps G1–G5 [F2.1, F2.2, F2.3, F1.2, ROLE5, N6, N9]
begin;
select plan(92);

-- Pin I6 and I7 to "now" so the file passes at any time after `supabase db reset`.
update public.initiatives set starts_at = now() - interval '30 minutes', ends_at = now() + interval '2 hours'
where id = '20000000-0000-4000-a000-000000000006';
update public.initiatives set starts_at = now() - interval '1 day 3 hours', ends_at = now() - interval '1 day'
where id = '20000000-0000-4000-a000-000000000007';
insert into public.schools (id, slug, name_ru, name_kk, name_en, city)
values ('00000000-0000-4000-a000-000000000002', 'other', 'Другая школа', 'Басқа мектеп', 'Other School', 'Алматы');
select tests.create_supabase_user('outsider', 'outsider@other.test');
update public.profiles set role = 'student', school_id = '00000000-0000-4000-a000-000000000002', grade = 9, onboarded_at = now(),
  school_verified_at = now(), school_verified_via = 'join_code' where id = tests.get_supabase_uid('outsider');
insert into private.participant_tokens (user_id, token) values (tests.get_supabase_uid('outsider'), 'otherSchoolStudent0001'),
  ('10000000-0000-4000-a000-000000000008', 'seedErasylUnverified01');   -- erasyl: limited mode (no membership)
select set_config('t.aru_i3', (select id::text from public.initiative_signups
  where initiative_id = '20000000-0000-4000-a000-000000000003' and user_id = '10000000-0000-4000-a000-000000000005'), true);
select set_config('t.aru_i7', (select id::text from public.initiative_signups
  where initiative_id = '20000000-0000-4000-a000-000000000007' and user_id = '10000000-0000-4000-a000-000000000005'), true);
select set_config('t.s1_i7', (select id::text from public.initiative_signups
  where initiative_id = '20000000-0000-4000-a000-000000000007' and user_id = '10000000-0000-4000-a000-000000000015'), true);

-- A. Curators (Δ3 item 3) [R8, R28]
select tests.authenticate_as('teacher');
select results_eq($$ select count(*)::int from public.initiatives where id = '20000000-0000-4000-a000-000000000003' $$,
                  array[1], 'staff see every initiative of the school');
select results_eq($$ select count(*)::int from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-000000000006' $$,
                  array[3], 'the curator sees the participants');
select results_eq($$ select private.can_curate_initiative('20000000-0000-4000-a000-000000000003') $$,
                  array[false], 'a colleagues initiative is not theirs to curate');
select tests.authenticate_as('zavuch');
select results_eq($$ select private.can_curate_initiative('20000000-0000-4000-a000-000000000006') $$,
                  array[true], 'the school admin curates every initiative of the school');

-- B. Proposals, labels and the adult rule (items 2 and 4)
select tests.authenticate_as_service_role();
select results_eq($$ select organizer_label is null from public.initiatives where id = '20000000-0000-4000-a000-000000000004' $$,
                  array[true], 'a student organiser is never named');
select tests.authenticate_as('dana');
with x as (insert into public.initiatives (title, starts_at, ends_at, location)
  values ('Сбор корма для приюта', now() + interval '10 days', now() + interval '10 days 2 hours', 'Школа') returning id)
select set_config('t.p1', id::text, true) from x;
with x as (insert into public.initiatives (title, starts_at, ends_at, location)
  values ('Чтения в детском саду', now() + interval '11 days', now() + interval '11 days 2 hours', 'Школа') returning id)
select set_config('t.p2', id::text, true) from x;
with x as (insert into public.initiatives (title, starts_at, ends_at, location, off_campus, adult_on_site, organized_by_school)
  values ('Уборка в парке', now() + interval '11 days', now() + interval '11 days 2 hours', 'Парк', true, true, true) returning id)
select set_config('t.p3', id::text, true) from x;
select lives_ok($$ select public.set_initiative_status(current_setting('t.p1')::uuid, 'pending_approval')::text $$,
                'dana submits a second proposal');
select throws_ok($$ select public.set_initiative_status(current_setting('t.p2')::uuid, 'pending_approval')::text $$,
                 'P0001', 'too_many_proposals', 'at most two proposals wait at a time');
select tests.authenticate_as_service_role();
select results_eq($$ select adult_on_site or organized_by_school from public.initiatives where id = current_setting('t.p3')::uuid $$,
                  array[false], 'a student cannot set the adult or the school flag');
select tests.authenticate_as('aru');
with x as (insert into public.initiatives (title, starts_at, ends_at, location, off_campus, visibility)
  values ('Посадка деревьев у реки', now() + interval '15 days', now() + interval '15 days 2 hours', 'Набережная', true, 'public') returning id)
select set_config('t.p4', id::text, true) from x;
select lives_ok($$ select public.set_initiative_status(current_setting('t.p4')::uuid, 'pending_approval')::text $$,
                'aru submits an action outside the school');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.set_initiative_status(current_setting('t.p4')::uuid, 'published')::text $$,
                 'P0001', 'adult_on_site_required', 'no approval without an adult on site');
select results_eq($$ select visibility::text from public.initiatives where id = current_setting('t.p4')::uuid $$,
                  array['school'::text], 'a student does not choose who else sees the action');
update public.initiatives set adult_on_site = true, visibility = 'public' where id = current_setting('t.p4')::uuid;
select results_eq($$ select public.set_initiative_status(current_setting('t.p4')::uuid, 'published', null, 2)::text $$,
                  array['published'], 'any verified teacher approves a proposal');
select tests.authenticate_as_service_role();
select results_eq($$ select approved_by = '10000000-0000-4000-a000-000000000003' and curator_label = 'Гульнара Сериковна' and hours_awarded = 2
                     from public.initiatives where id = current_setting('t.p4')::uuid $$,
                  array[true], 'approval records the curator and the hours');
select results_eq($$ select count(*)::int from public.notifications where user_id = '10000000-0000-4000-a000-000000000002' and kind = 'initiative.proposed'
                     and payload ->> 'initiative_id' = current_setting('t.p4') $$,
                  array[1], 'the school admin heard about the proposal (N-34)');
select results_eq($$ select payload ->> 'name' from public.notifications where user_id = '10000000-0000-4000-a000-000000000005' and kind = 'initiative.approved' $$,
                  array['Гульнара Сериковна'::text], 'N-09 names the curator');
select tests.clear_authentication();
select results_eq($$ select organizer_label is null and curator_label = 'Гульнара Сериковна' from public.showcase_initiatives() where id = current_setting('t.p4')::uuid $$,
                  array[true], 'a guest sees the curator, never the student');

-- C. Joining (items 1 and 11, gaps G2 and G3)
select tests.authenticate_as('teacher');
with x as (insert into public.initiatives (title, starts_at, ends_at, location, grade_min, grade_max)
  values ('Профориентация для 11 классов', now() + interval '6 days', now() + interval '6 days 2 hours', 'Актовый зал', 11, 11) returning id)
select set_config('t.g1', id::text, true) from x;
select public.set_initiative_status(current_setting('t.g1')::uuid, 'published')::text;
select tests.authenticate_as('s3');
select throws_ok($$ select * from public.join_initiative(current_setting('t.g1')::uuid) $$,
                 'P0001', 'grade_out_of_range', 'the grade limit holds on the server');
select tests.authenticate_as('dana');
select results_eq($$ select status::text from public.join_initiative(current_setting('t.g1')::uuid) $$,
                  array['registered'], 'a grade inside the limit joins');
select tests.authenticate_as('s4');
select results_eq($$ select waitlist_position from public.join_initiative('20000000-0000-4000-a000-000000000001') $$,
                  array[2], 'a full action puts s4 second in the queue');
select results_eq($$ select payload ->> 'position' from public.notifications where user_id = auth.uid() and kind = 'signup.waitlisted'
                     and payload ->> 'initiative_id' = '20000000-0000-4000-a000-000000000001' $$,
                  array['2'::text], 'N-02 carries the position');
select results_eq($$ select my_waitlist_position from public.initiative_feed where id = '20000000-0000-4000-a000-000000000001' $$,
                  array[2], 'and the feed keeps it after a reload');
select tests.authenticate_as('aru');
select results_eq($$ select matches_interests from public.initiative_feed where id = '20000000-0000-4000-a000-000000000001' $$,
                  array[true], 'the category matches her interests');

-- D. Attendance (items 6 and 7, gap G5)
select tests.authenticate_as('teacher');
with x as (insert into public.initiatives (title, starts_at, ends_at, location, capacity)
  values ('Встреча гостей', now() + interval '90 minutes', now() + interval '3 hours', 'Холл', 1) returning id)
select set_config('t.e1', id::text, true) from x;
select public.set_initiative_status(current_setting('t.e1')::uuid, 'published')::text;
select throws_ok($$ select * from public.mark_attendance(current_setting('t.e1')::uuid, '10000000-0000-4000-a000-000000000005') $$,
                 'P0001', 'too_early', 'marking opens one hour before the start');
select tests.authenticate_as('s1');
select * from public.join_initiative(current_setting('t.e1')::uuid);
select tests.authenticate_as('s2');
select * from public.join_initiative(current_setting('t.e1')::uuid);
select tests.authenticate_as('s1');
select results_eq($$ select promoted from public.leave_initiative(current_setting('t.e1')::uuid) $$,
                  array[0], 'nobody is promoted in the last two hours');
select tests.authenticate_as('timur');
select throws_ok($$ select * from public.mark_attendance('20000000-0000-4000-a000-000000000006', p_participant_token => 'qadam:p:seedTimParticipant0001') $$,
                 'P0001', 'cannot_mark_self', 'a coordinator cannot mark themselves');
select results_eq($$ select result from public.mark_attendance('20000000-0000-4000-a000-000000000006', p_participant_token => 'qadam:p:seedAruParticipant0001') $$,
                  array['marked'::text], 'a coordinator scans a participant');
select results_eq($$ select result from public.mark_attendance('20000000-0000-4000-a000-000000000006', p_participant_token => 'qadam:p:seedAruParticipant0001') $$,
                  array['already_marked'::text], 'a second scan changes nothing');
select tests.authenticate_as('teacher');
select results_eq($$ select result || ':' || coalesce(display_name, '∅') from public.mark_attendance('20000000-0000-4000-a000-000000000006', p_participant_token => 'qadam:p:otherSchoolStudent0001') $$,
                  array['invalid_token:∅'::text], 'a student of another school stays anonymous');
select results_eq($$ select result || ':' || coalesce(display_name, '∅') from public.mark_attendance('20000000-0000-4000-a000-000000000006', p_participant_token => 'qadam:p:seedErasylUnverified01', p_allow_walk_in => true) $$,
                  array['invalid_token:∅'::text], 'an account without a school is no walk-in');
select results_eq($$ select result from public.mark_attendance('20000000-0000-4000-a000-000000000006', p_participant_token => 'qadam:p:seedS4xParticipant0001') $$,
                  array['not_registered'::text], 'a schoolmate off the list is recognised');
select results_eq($$ select result from public.mark_attendance('20000000-0000-4000-a000-000000000006', p_participant_token => 'qadam:p:seedS4xParticipant0001', p_present => true, p_allow_walk_in => true) $$,
                  array['marked'::text], 'and can be added on the spot');
select tests.authenticate_as_service_role();
select results_eq($$ select attendance_method from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-000000000006' and user_id = '10000000-0000-4000-a000-000000000018' $$,
                  array['walk_in'::text], 'as a walk-in');

-- E. Confirmation (items 8 and 9)
select tests.authenticate_as('teacher');
select results_eq($$ select public.set_signup_hours(current_setting('t.aru_i7')::uuid, 2.5, 'Ушла раньше') $$,
                  array[2.5::numeric], 'the curator corrects hours before confirming');
select throws_ok($$ select public.set_signup_hours(current_setting('t.aru_i7')::uuid, 2.5, 'ок') $$,
                 'P0001', 'reason_required', 'with a real reason');
select public.set_signup_hours(current_setting('t.s1_i7')::uuid, 10, 'Весь день на площадке');
select throws_ok($$ select * from public.confirm_attendance('20000000-0000-4000-a000-000000000006') $$,
                 'P0001', 'initiative_not_finished', 'not before the end');
select set_config('t.conf', (select json_agg(c)::text from public.confirm_attendance('20000000-0000-4000-a000-000000000007') c), true);
select results_eq($$ select json_array_length(current_setting('t.conf')::json) $$,
                  array[2], 'both attended students are confirmed');
select results_eq($$ select ((r ->> 'hours')::numeric = 8 and (r ->> 'capped')::boolean) from json_array_elements(current_setting('t.conf')::json) r
                     where r ->> 'user_id' = '10000000-0000-4000-a000-000000000015' $$,
                  array[true], 'at most eight hours a day');
select results_eq($$ select ((r ->> 'hours')::numeric = 2.5 and not (r ->> 'capped')::boolean) from json_array_elements(current_setting('t.conf')::json) r
                     where r ->> 'user_id' = '10000000-0000-4000-a000-000000000005' $$,
                  array[true], 'the corrected hours count');
select tests.authenticate_as_service_role();
select results_eq($$ select status::text from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-000000000007' and user_id = '10000000-0000-4000-a000-000000000018' $$,
                  array['no_show'], 'who did not come is marked as absent');
select results_eq($$ select status::text from public.initiatives where id = '20000000-0000-4000-a000-000000000007' $$,
                  array['completed'], 'a full confirmation completes the action');
select results_eq($$ select kind::text || ':' || hours from public.certificates where initiative_id = '20000000-0000-4000-a000-000000000007' and recipient_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['volunteer_hours:2.5'], 'the certificate carries the corrected hours');
select results_eq($$ select payload ->> 'hours' from public.notifications where user_id = '10000000-0000-4000-a000-000000000005' and kind = 'certificate.issued'
                     and payload ->> 'title' = 'Уборка школьного двора' $$,
                  array['2.5'::text], 'and N-08 says so');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.set_signup_hours(current_setting('t.aru_i7')::uuid, 3, 'Исправление') $$,
                 'P0001', 'signup_already_confirmed', 'confirmed hours are closed to the curator');

-- F. Corrections and disputes (item 10, gap G4)
select tests.authenticate_as('aru');
select lives_ok($$ select public.dispute_hours(current_setting('t.aru_i3')::uuid, 'Я была 3 часа, а не 2') $$,
                'a student reports an error');
select throws_ok($$ select public.dispute_hours(current_setting('t.aru_i3')::uuid, 'Я была 3 часа, а не 2') $$,
                 'P0001', 'already_reported', 'once per action');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int from public.notifications where user_id = '10000000-0000-4000-a000-000000000002' and kind = 'hours.dispute' $$,
                  array[1], 'the curator hears about it');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.adjust_hours(current_setting('t.aru_i3')::uuid, 3, 'По заявлению ученицы') $$,
                 '42501', null, 'a teacher cannot adjust confirmed hours');
select tests.authenticate_as('zavuch');
select throws_ok($$ select public.adjust_hours(current_setting('t.aru_i3')::uuid, 3, 'По заявлению ученицы') $$,
                 'P0001', 'invalid_transition', 'beside a valid certificate the hours do not change alone (P7 G11)');
select public.revoke_certificate(c.code, 'Часы указаны неверно') from public.certificates c where c.signup_id = current_setting('t.aru_i3')::uuid;
select lives_ok($$ select public.adjust_hours(current_setting('t.aru_i3')::uuid, 3, 'По заявлению ученицы') $$,
                'the school admin can, within seven days');
select tests.authenticate_as_service_role();
select results_eq($$ select sum(hours) from public.hours_ledger where user_id = '10000000-0000-4000-a000-000000000005' and initiative_id = '20000000-0000-4000-a000-000000000003' $$,
                  array[3.0::numeric], 'the ledger adds up to the corrected total');
select tests.authenticate_as('dana');
select throws_ok($$ select public.adjust_hours(current_setting('t.aru_i3')::uuid, 5, 'Просто так') $$,
                 '42501', null, 'a student cannot adjust hours');
select throws_ok($$ select public.set_signup_hours(current_setting('t.s1_i7')::uuid, 5, 'Просто так') $$,
                 '42501', null, 'nor set them');

-- G. Changes, cancelling and flags (items 4, 5, 12 and 3, gaps G1 and G2)
select tests.authenticate_as('teacher');
update public.initiatives set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = '20000000-0000-4000-a000-000000000001';
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int from public.notifications where kind = 'initiative.changed' and payload ->> 'initiative_id' = '20000000-0000-4000-a000-000000000001' $$,
                  array[5], 'everyone on the list and in the queue hears about a new time (N-04)');
select tests.authenticate_as('teacher');
select public.set_initiative_status('20000000-0000-4000-a000-000000000001', 'cancelled', 'Дождь');
select results_eq($$ select registered_count = 0 and waitlist_count = 0 from public.initiatives where id = '20000000-0000-4000-a000-000000000001' $$,
                  array[true], 'cancelling empties the list');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int from public.notifications where kind = 'initiative.cancelled' and payload ->> 'initiative_id' = '20000000-0000-4000-a000-000000000001'
                     and payload ->> 'reason' = 'Дождь' $$,
                  array[5], 'and tells everyone why (N-05)');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.set_initiative_status('20000000-0000-4000-a000-000000000003', 'cancelled', 'Дождь') $$,
                 '42501', null, 'only the curator cancels');
select throws_ok($$ update public.initiatives set cover_path = 'x.webp' where id = '20000000-0000-4000-a000-000000000006' $$,
                 '42501', null, 'covers are closed (R30)');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('initiative-covers', '20000000-0000-4000-a000-000000000006/x.webp', auth.uid()::text) $$,
                 '42501', null, 'and so is their storage');
select throws_ok($$ with x as (insert into public.initiatives (title, starts_at, ends_at, location, organized_by_school)
                     values ('День открытых дверей', now() + interval '9 days', now() + interval '9 days 2 hours', 'Школа', true) returning id) select id from x $$,
                 '42501', 'forbidden', 'only the school admin publishes in the name of the school');
select tests.authenticate_as('zavuch');
select lives_ok($$ with x as (insert into public.initiatives (title, starts_at, ends_at, location, organized_by_school)
                     values ('День открытых дверей', now() + interval '9 days', now() + interval '9 days 2 hours', 'Школа', true) returning id) select id from x $$,
                'and the school admin does');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.grant_coordinator('10000000-0000-4000-a000-000000000007', 'initiative', '20000000-0000-4000-a000-000000000003') $$,
                 '42501', null, 'coordinators are named by the curator');
select lives_ok($$ select public.grant_coordinator('10000000-0000-4000-a000-000000000007', 'initiative', '20000000-0000-4000-a000-000000000006', now() + interval '1 day') $$,
                'who names dana until tomorrow');
select tests.authenticate_as('dana');
select results_eq($$ select payload ->> 'title' from public.notifications where user_id = auth.uid() and kind = 'coordinator.granted' $$,
                  array['Помощь в школьной библиотеке'::text], 'N-23 names the action');
select results_eq($$ select count(*)::int from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-000000000006' $$,
                  array[4], 'a coordinator sees the whole list');
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-000000000006' $$,
                  array[1], 'a participant sees only their own row');

-- G6. The meeting link is for participants and staff (P3-S24)
select tests.clear_authentication();
reset role;
insert into public.initiatives (id, school_id, created_by, title, format, status, starts_at, ends_at, online_url)
values ('20000000-0000-4000-a000-0000000000f1', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
        'Онлайн-занятия с младшими', 'online', 'published', now() + interval '6 days', now() + interval '6 days 1 hour', 'https://meet.example.test/room');
select tests.authenticate_as('aru');
select throws_ok($$ select online_url from public.initiatives where id = '20000000-0000-4000-a000-0000000000f1' $$,
                 '42501', null, 'the link column is closed to every signed-in reader');
select results_eq($$ select title from public.initiatives where id = '20000000-0000-4000-a000-0000000000f1' $$,
                  array['Онлайн-занятия с младшими'::text], 'the rest of the action is not');
select results_eq($$ select public.initiative_link('20000000-0000-4000-a000-0000000000f1') is null $$,
                  array[true], 'a student who has not joined gets no link');
select public.join_initiative('20000000-0000-4000-a000-0000000000f1');
select results_eq($$ select public.initiative_link('20000000-0000-4000-a000-0000000000f1') $$,
                  array['https://meet.example.test/room'::text], 'joining opens it');
select public.leave_initiative('20000000-0000-4000-a000-0000000000f1');
select results_eq($$ select public.initiative_link('20000000-0000-4000-a000-0000000000f1') is null $$,
                  array[true], 'leaving closes it again');
select tests.authenticate_as('teacher');
select results_eq($$ select public.initiative_link('20000000-0000-4000-a000-0000000000f1') $$,
                  array['https://meet.example.test/room'::text], 'staff of the school read it');
select tests.authenticate_as('outsider');
select results_eq($$ select public.initiative_link('20000000-0000-4000-a000-0000000000f1') is null $$,
                  array[true], 'a student of another school does not');
select results_eq($$ select has_function_privilege('anon', 'public.initiative_link(uuid)', 'execute') $$,
                  array[false], 'and guests cannot ask');

-- G7. Hours and disputes in the list of participants (N8, ROLE5)
select tests.authenticate_as_service_role();
update public.initiative_signups set disputed_at = now(), dispute_message = 'Акция шла три часа'
where id = current_setting('t.aru_i3')::uuid;
select tests.authenticate_as('timur');
select isnt_empty($$ select id from public.initiative_signups where id = current_setting('t.aru_i3')::uuid $$,
                  'the coordinator of the school reads the list');
select throws_ok($$ select dispute_message from public.initiative_signups $$, '42501', null, 'not the words of a dispute');
select throws_ok($$ select hours from public.initiative_signups $$, '42501', null, 'nor the hours');
select is_empty($$ select * from public.signup_details('20000000-0000-4000-a000-000000000003') $$, 'and the function gives none');
select tests.authenticate_as('aru');
select results_eq($$ select dispute_message from public.signup_details() where signup_id = current_setting('t.aru_i3')::uuid $$,
                  array['Акция шла три часа'::text], 'the student reads their own');
select tests.authenticate_as('zavuch');
select results_eq($$ select dispute_message from public.signup_details('20000000-0000-4000-a000-000000000003') where signup_id = current_setting('t.aru_i3')::uuid $$,
                  array['Акция шла три часа'::text], 'and so does a curator');
select throws_ok($$ select note from public.hours_ledger $$, '42501', null, 'the reason of a correction stays in the audit log');

-- G8. Cancelling an action with a marked student (docs/01 §7.3)
select tests.clear_authentication();
reset role;
insert into public.initiatives (id, school_id, created_by, title, status, starts_at, ends_at, hours_awarded)
values ('20000000-0000-4000-a000-0000000000f2', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
        'Уборка парка', 'published', now() - interval '30 minutes', now() + interval '1 hour', 2);
insert into public.initiative_signups (initiative_id, user_id, status)
values ('20000000-0000-4000-a000-0000000000f2', '10000000-0000-4000-a000-000000000005', 'registered');
select tests.authenticate_as('teacher');
select public.mark_attendance('20000000-0000-4000-a000-0000000000f2', p_user_id => '10000000-0000-4000-a000-000000000005');
select lives_ok($$ select public.set_initiative_status('20000000-0000-4000-a000-0000000000f2', 'cancelled', 'Начался шторм') $$,
                'an action that has begun can be cancelled');
select results_eq($$ select status::text from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-0000000000f2' $$,
                  array['cancelled'::text], 'a marked student does not wait for hours for ever');
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from public.notifications where user_id = auth.uid() and kind = 'initiative.cancelled'
                     and payload ->> 'initiative_id' = '20000000-0000-4000-a000-0000000000f2' $$, array[1], 'and is told why');

-- G8. What a student writes past the form, and drafts nobody has sent
select tests.authenticate_as('dana');
with x as (insert into public.initiatives (title, summary, description, tags, starts_at, ends_at, signup_deadline, location, visibility, partner_ids)
  values ('Сбор книг', 'Пишите мне в чат', 'Собираем  книги для детского дома.', array['чат'], now() + interval '20 days',
          now() + interval '20 days 2 hours', now() - interval '1 day', 'Холл', 'public', array[gen_random_uuid()]) returning id)
select set_config('t.p5', id::text, true) from x;
select results_eq($$ select summary, cardinality(tags), signup_deadline is null from public.initiatives where id = current_setting('t.p5')::uuid $$,
                  $$ values ('Собираем книги для детского дома.', 0, true) $$, 'only what the teacher will see is stored');
select results_eq($$ select visibility::text, cardinality(partner_ids) from public.initiatives where id = current_setting('t.p5')::uuid $$,
                  $$ values ('school', 0) $$, 'and neither the audience nor a partner is for the student to choose');
update public.initiatives set visibility = 'public', partner_ids = array[gen_random_uuid()], tags = array['чат'], summary = 'Чат',
  signup_deadline = now() - interval '1 day' where id = current_setting('t.p5')::uuid;
select results_eq($$ select visibility::text, cardinality(partner_ids), cardinality(tags), summary, signup_deadline is null
                       from public.initiatives where id = current_setting('t.p5')::uuid $$,
                  $$ values ('school', 0, 0, 'Собираем книги для детского дома.', true) $$, 'not by a later change either');
select tests.authenticate_as('zavuch');
select throws_ok($$ select public.set_initiative_status(current_setting('t.p5')::uuid, 'published') $$, 'P0001', 'invalid_transition',
                 'nobody publishes the draft of a student');
select tests.authenticate_as('s4');
with x as (insert into public.initiatives (title, starts_at, ends_at, location)
  values ('Уборка класса', now() + interval '21 days', now() + interval '21 days 1 hour', 'Кабинет 12') returning id)
select set_config('t.p6', id::text, true) from x;
select lives_ok($$ do $x$ begin for n in 1..10 loop
  perform public.set_initiative_status(current_setting('t.p6')::uuid, 'pending_approval');
  perform public.set_initiative_status(current_setting('t.p6')::uuid, 'draft'); end loop; end $x$ $$, 'ten times a day a proposal can be sent');
select throws_ok($$ select public.set_initiative_status(current_setting('t.p6')::uuid, 'pending_approval') $$, 'PT429', null,
                 'and not an eleventh time: every one notifies a teacher');

-- G9. A correction counts towards the 8 hours of its day
select tests.clear_authentication();
reset role;
insert into public.initiatives (id, school_id, created_by, title, status, starts_at, ends_at, hours_awarded)
select ('20000000-0000-4000-a000-0000000000' || x.n)::uuid, '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
       'День помощи ' || x.n, 'published', d.noon, d.noon + interval '1 hour', x.h
from (values ('f3', 8), ('f4', 3)) x(n, h),
     lateral (select ((now() at time zone 'Asia/Almaty')::date - 5 + time '12:00') at time zone 'Asia/Almaty' as noon) d;
insert into public.initiative_signups (initiative_id, user_id, status, attended_at, attendance_method)
select i, '10000000-0000-4000-a000-000000000015'::uuid, 'attended', now(), 'manual'
from unnest(array['20000000-0000-4000-a000-0000000000f3', '20000000-0000-4000-a000-0000000000f4']::uuid[]) i;
select tests.authenticate_as('zavuch');
select results_eq($$ select hours from public.confirm_attendance('20000000-0000-4000-a000-0000000000f3') $$, array[8.0], 'eight hours');
select public.revoke_certificate(c.code, 'Ушёл раньше') from public.certificates c where c.initiative_id = '20000000-0000-4000-a000-0000000000f3';
select public.adjust_hours(s.id, 2, 'Ушёл раньше') from public.initiative_signups s where s.initiative_id = '20000000-0000-4000-a000-0000000000f3';
select results_eq($$ select hours from public.confirm_attendance('20000000-0000-4000-a000-0000000000f4') $$, array[3.0],
                  'corrected to two leave room for the second action of the day');

-- The school removed the account: no meeting link any more
select tests.clear_authentication();
reset role;
insert into public.initiative_signups (initiative_id, user_id, status)
values ('20000000-0000-4000-a000-0000000000f1', '10000000-0000-4000-a000-000000000016', 'registered');
update public.profiles set school_verified_at = null, school_verified_via = null where id = '10000000-0000-4000-a000-000000000016';
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-a000-000000000016","role":"authenticated"}', true);
set local role authenticated;
select results_eq($$ select public.initiative_link('20000000-0000-4000-a000-0000000000f1') is null $$, array[true],
                  'a removed student keeps no link');

select * from finish();
rollback;
