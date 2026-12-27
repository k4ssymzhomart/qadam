-- Δ5 (P5): committee masking, people search gate, defence date, report holds, school_admin-only moderation.
begin;
select plan(49);
select tests.authenticate_as_service_role();
select set_config('t.reports0', (select count(*) from public.reports)::text, true);
select set_config('t.closed0', (select count(*) from public.reports where status <> 'open')::text, true);
select set_config('t.new0', (select count(*) from public.notifications
                             where user_id = '10000000-0000-4000-a000-000000000002' and kind = 'report.new')::text, true);
select set_config('t.resolved0', (select count(*) from public.notifications
                                  where user_id = '10000000-0000-4000-a000-000000000007' and kind = 'report.resolved')::text, true);

-- A. API surface
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'public' and p.proname = 'review_work' and p.pronargs = 5),
          'the 5-argument review_work is gone');
select ok(has_function_privilege('authenticated', 'public.review_work(uuid, public.work_status, smallint, text, boolean, date, timestamptz, public.work_status)', 'execute')
          and not has_function_privilege('anon', 'public.review_work(uuid, public.work_status, smallint, text, boolean, date, timestamptz, public.work_status)', 'execute'),
          'review_work(…, p_defended_on) is for signed-in users only');

-- B. Committees read works and certificates only through the audited RPCs (R6)
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int from public.works $$, array[0], 'committee reads no works rows');
select results_eq($$ select count(*)::int from public.certificates $$, array[0], 'committee reads no certificate rows');
select results_eq($$ select count(*)::int from public.work_files $$, array[0], 'committee reads no work_files rows');
select set_config('t.detail', public.committee_student_detail('10000000-0000-4000-a000-000000000005')::text, true);
select ok(not jsonb_path_exists(current_setting('t.detail')::jsonb, '$.works[*].grade')
          and not jsonb_path_exists(current_setting('t.detail')::jsonb, '$.certificates[*].grade'),
          'committee_student_detail carries no marks');
select ok(jsonb_path_exists(current_setting('t.detail')::jsonb, '$.works[*].reviewer'), 'each work names the deciding teacher');
select ok(exists (select 1 from jsonb_array_elements(current_setting('t.detail')::jsonb -> 'hours_by_initiative') x
                  where x ->> 'title' = 'Сбор макулатуры' and (x ->> 'hours')::numeric > 0), 'confirmed hours per initiative');
select ok(public.get_work('50000000-0000-4000-a000-000000000001') is not null
          and (public.get_work('50000000-0000-4000-a000-000000000001') ->> 'last_grade') is null,
          'committee opens the work through get_work, without the mark');
select tests.authenticate_as('teacher');
select results_eq($$ select public.get_work('50000000-0000-4000-a000-000000000001') ->> 'last_grade' $$, array['5'],
                  'staff still see the mark');

-- C. People in global search: staff, committee, admin only (CAP-E6)
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from public.global_search('Тимур') where section = 'profiles' $$, array[0],
                  'a member student gets no people from search');
select tests.authenticate_as('teacher');
select ok((select count(*) from public.global_search('Тимур') where section = 'profiles') >= 1,
          'verified staff find people of their school');
select tests.authenticate_as('committee');
select results_eq($$ select url from public.global_search('Аружан') where section = 'profiles' $$,
                  array['/committee/students/10000000-0000-4000-a000-000000000005'], 'committee finds opted-in students, with a link');

-- D. Defence date (US-TCH-04)
select tests.authenticate_as('teacher');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 4::smallint, 'Хорошо', true,
                                                     (now() at time zone 'Asia/Almaty')::date + 1) $$,
                 '22023', 'invalid_input', 'a defence dated tomorrow is refused');
select lives_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 4::smallint, 'Хорошо', true,
                                                    (now() at time zone 'Asia/Almaty')::date - 1) $$,
                'a defence dated yesterday is accepted');
select tests.authenticate_as_service_role();
select results_eq($$ select defended_at = ((((now() at time zone 'Asia/Almaty')::date - 1) + time '12:00') at time zone 'Asia/Almaty')
                     from public.works where id = '50000000-0000-4000-a000-000000000003' $$, array[true],
                  'defended_at is that day at 12:00 Asia/Almaty');
select results_eq($$ select snapshot ->> 'defended_on' from public.certificates
                     where work_id = '50000000-0000-4000-a000-000000000003' and kind = 'project_defense' $$,
                  array[((now() at time zone 'Asia/Almaty')::date - 1)::text], 'the certificate snapshot carries the date');
select tests.authenticate_as('teacher');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000002', 'reviewed', 4::smallint, null, true,
                                                     (now() at time zone 'Asia/Almaty')::date - 10) $$,
                 '22023', 'invalid_input', 'a defence before the first submission is refused');
select results_eq($$ select cardinality(certificate_codes) from public.review_work('50000000-0000-4000-a000-000000000002', 'reviewed',
                     4::smallint, null, true, (now() at time zone 'Asia/Almaty')::date) $$, array[1],
                  'a defence recorded later on a reviewed work issues the certificate');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000002', 'reviewed', 4::smallint, null, true) $$,
                 'P0001', 'not_reviewable', 'a defence is recorded once');

-- E. Reports, holds and school_admin-only moderation (docs/01 §7.9)
select tests.authenticate_as('aru');
select throws_ok($$ insert into public.reports (target_type, target_id, reason)
                    values ('work', '50000000-0000-4000-a000-000000000001', 'spam') $$,
                 'P0001', 'cannot_report_own', 'no reports on own content');
select tests.authenticate_as('dana');
select lives_ok($$ insert into public.reports (target_type, target_id, reason)
                   values ('work', '50000000-0000-4000-a000-000000000001', 'plagiarism') $$, 'a schoolmate reports a public work');
select tests.clear_authentication();
select results_eq($$ select count(*)::int from public.showcase_works() where id = '50000000-0000-4000-a000-000000000001' $$, array[0],
                  'a reported work leaves the public showcase at once (public_hold)');
select tests.authenticate_as('timur');
select results_eq($$ select count(*)::int from public.school_works() where id = '50000000-0000-4000-a000-000000000001' $$, array[1],
                  'one report keeps it in the school feed');
select tests.authenticate_as('dana');
select lives_ok($$ insert into public.reports (target_type, target_id, reason) values
                   ('work', '50000000-0000-4000-a000-000000000003', 'spam'), ('work', '50000000-0000-4000-a000-000000000004', 'spam'),
                   ('work', '50000000-0000-4000-a000-000000000006', 'spam'), ('initiative', '20000000-0000-4000-a000-000000000001', 'spam'),
                   ('initiative', '20000000-0000-4000-a000-000000000002', 'spam'), ('initiative', '20000000-0000-4000-a000-000000000003', 'spam'),
                   ('initiative', '20000000-0000-4000-a000-000000000005', 'spam'), ('hackathon', '40000000-0000-4000-a000-000000000001', 'spam'),
                   ('team', '30000000-0000-4000-a000-000000000001', 'spam') $$,
                '10 reports in a day are allowed');
select throws_ok($$ insert into public.reports (target_type, target_id, reason)
                    values ('initiative', '20000000-0000-4000-a000-000000000001', 'spam') $$,
                 'PT429', 'rate_limited', 'the 11th report in a day is refused');
select tests.authenticate_as('s3');
select lives_ok($$ insert into public.reports (target_type, target_id, reason)
                   values ('work', '50000000-0000-4000-a000-000000000001', 'inappropriate') $$, 'second distinct reporter');
select tests.authenticate_as('s4');
select lives_ok($$ insert into public.reports (target_type, target_id, reason)
                   values ('work', '50000000-0000-4000-a000-000000000001', 'other') $$, 'third distinct reporter');
select tests.authenticate_as('timur');
select results_eq($$ select count(*)::int from public.school_works() where id = '50000000-0000-4000-a000-000000000001' $$, array[0],
                  'three distinct reporters also take it out of the school feed');
select tests.authenticate_as_service_role();
select results_eq($$ select hidden_reason from public.works where id = '50000000-0000-4000-a000-000000000001' $$, array['reports'],
                  'hidden_reason = reports');
select tests.authenticate_as('teacher');
select lives_ok($$ insert into public.reports (target_type, target_id, reason, details)
                   values ('work', '50000000-0000-4000-a000-000000000002', 'personal_data', 'Фамилия в файле') $$,
                'a teacher reports personal data in a file');
select tests.authenticate_as_service_role();
select results_eq($$ select is_hidden from public.works where id = '50000000-0000-4000-a000-000000000002' $$, array[true],
                  'one personal-data report by staff hides the work');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000002', false) $$, '42501', null,
                 'a teacher cannot moderate (school_admin only)');
select results_eq($$ select count(*)::int from public.reports $$, array[1], 'a teacher reads only own reports');
select lives_ok($$ update public.reports set status = 'dismissed' where status = 'open' $$, 'a teacher''s update runs');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int - current_setting('t.closed0')::int from public.reports where status <> 'open' $$, array[0],
                  '… and changes no report');
select tests.authenticate_as('zavuch');
select results_eq($$ select count(*)::int - current_setting('t.new0')::int from public.notifications where kind = 'report.new' $$,
                  array[13], 'the school_admin gets report.new for every report');
select results_eq($$ select count(*)::int - current_setting('t.reports0')::int from public.reports $$, array[13],
                  'the school_admin reads every report of the school');
select lives_ok($$ update public.reports set status = 'dismissed', resolution_note = 'Нарушений нет'
                   where target_type = 'work' and target_id = '50000000-0000-4000-a000-000000000001' and status = 'open' $$,
                'the school_admin keeps the work («Оставить»)');
select tests.authenticate_as_service_role();
select results_eq($$ select not public_hold and not is_hidden and hidden_reason is null
                     from public.works where id = '50000000-0000-4000-a000-000000000001' $$, array[true],
                  'dismissing every open report returns the work to every surface');
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int - current_setting('t.resolved0')::int from public.notifications where kind = 'report.resolved' $$,
                  array[1], 'the reporter hears back (report.resolved)');
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000002', true, 'Личные данные в файле') $$,
                'the school_admin hides a work («Скрыть»)');
select lives_ok($$ update public.reports set status = 'resolved'
                   where target_type = 'work' and target_id = '50000000-0000-4000-a000-000000000002' and status = 'open' $$,
                '… and resolves its report');
select tests.authenticate_as_service_role();
select results_eq($$ select hidden_reason from public.works where id = '50000000-0000-4000-a000-000000000002' $$, array['moderation'],
                  'a moderation hide survives the resolution');
select tests.authenticate_as('s1');
select throws_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000001', true) $$, '42501', null,
                 'students cannot moderate (NULL-check regression)');
-- G14: only the school records that a parent agrees, or that a student is 18. A year of birth the student types counts for nothing.
select tests.authenticate_as('s1');
select lives_ok($$ update public.profile_private set birth_year = 1990 where user_id = (select auth.uid()) $$, 'a student writes any year of birth');
select throws_ok($$ select public.set_committee_visibility(true) $$, 'P0001', 'guardian_consent_required',
                 '… and is still not open to committees without the consent');
select tests.authenticate_as('zavuch');
select is(public.record_guardian_consent('10000000-0000-4000-a000-000000000015', true, 'adult_self'), true, 'the school records «ученику уже 18»');
select tests.authenticate_as('s1');
select is(public.set_committee_visibility(true), true, '… and now the student may open the profile');
select * from finish();
rollback;
