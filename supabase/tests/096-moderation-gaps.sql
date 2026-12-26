-- P5 gap fills G1, G3, G5 and G6 and the merge of Δ4's G7 (PROGRESS.md › P5 › Decisions): what a removed account keeps, who still reads a
-- reported work, and that a decision is about the text the teacher has read. Team «Smart Astana»: timur leads, aru and s1 are members; work …0006 is theirs.
begin;
select plan(39);
select tests.authenticate_as_service_role();
-- a team work that waits for review, by timur
insert into public.works (id, type, author_id, school_id, team_id, title, body, subject, visibility, author_display)
values ('50000000-0000-4000-a000-0000000000a1', 'project', '10000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000001',
        '30000000-0000-4000-a000-000000000001', 'Датчик воздуха для класса', repeat('Описание работы команды. ', 8), 'physics', 'school', 'name');
update public.works set status = 'submitted', submitted_at = now() where id = '50000000-0000-4000-a000-0000000000a1';
select tests.authenticate_as('aru');
select ok(private.can_view_work('50000000-0000-4000-a000-0000000000a1'), 'a team member opens the unreviewed team work');
select ok((public.get_work('50000000-0000-4000-a000-0000000000a1') ->> 'is_mine')::boolean, '… as one of its authors');

-- A. «Не наш ученик»: the school takes its confirmation of aru back
select tests.authenticate_as('teacher');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000005', false) $$, 'the school removes aru');
select tests.authenticate_as('aru');
select ok(not private.can_view_work('50000000-0000-4000-a000-0000000000a1'), 'a removed account no longer opens the team work (G7 of Δ4)');
select ok(public.get_work('50000000-0000-4000-a000-0000000000a1') is null, '… nor through get_work');
select results_eq($$ select count(*)::int from public.global_search('Датчик') where section = 'works' $$, array[0], '… nor through the search');
select ok(private.can_view_work('50000000-0000-4000-a000-000000000005'), '… but keeps its own draft');
select tests.authenticate_as_service_role();
select set_config('t.aru_news', (select count(*) from public.notifications where user_id = '10000000-0000-4000-a000-000000000005')::text, true);
select set_config('t.aru_certs', (select count(*) from public.certificates where recipient_id = '10000000-0000-4000-a000-000000000005')::text, true);
select tests.authenticate_as('teacher');
select results_eq($$ select cardinality(certificate_codes) from public.review_work('50000000-0000-4000-a000-0000000000a1', 'reviewed', 5::smallint,
                     'Отлично', true) $$, array[2], 'the defence goes to the two members the school confirms (G1)');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int - current_setting('t.aru_certs')::int from public.certificates
                     where recipient_id = '10000000-0000-4000-a000-000000000005' $$, array[0], '… and not to the removed account');
select results_eq($$ select count(*)::int - current_setting('t.aru_news')::int from public.notifications
                     where user_id = '10000000-0000-4000-a000-000000000005' $$, array[0], '… which hears nothing about the mark either');
select results_eq($$ select count(*)::int from public.notifications where kind = 'work.reviewed'
                     and payload ->> 'work_id' = '50000000-0000-4000-a000-0000000000a1' $$, array[2], 'the author and the other member do');

-- a removed author still learns the decision about the own work, without a certificate of the school
select tests.authenticate_as('teacher');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000015', false) $$, 'the school removes s1');
select results_eq($$ select cardinality(certificate_codes) from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 4::smallint,
                     null, true) $$, array[0], 'a removed author gets no certificate');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int from public.notifications where kind = 'work.reviewed' and user_id = '10000000-0000-4000-a000-000000000015'
                     and payload ->> 'work_id' = '50000000-0000-4000-a000-000000000003' $$, array[1], '… but reads that the work was reviewed');

-- B. Who opens a reported public work (…0001, by aru; confirmed again, open to committees)
select tests.authenticate_as('teacher');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000005', true) $$, 'the school confirms aru again');
select tests.authenticate_as_service_role();
update public.profiles set committee_visible = true where id = '10000000-0000-4000-a000-000000000005';
select tests.authenticate_as('dana');
select lives_ok($$ insert into public.reports (target_type, target_id, reason) values ('work', '50000000-0000-4000-a000-000000000001', 'bullying') $$,
                'dana reports it');
select ok(private.can_view_work('50000000-0000-4000-a000-000000000001'), 'a schoolmate still opens it');
select tests.authenticate_as('committee');
select ok(private.can_view_work('50000000-0000-4000-a000-000000000001'), 'a committee the author has opened up to still opens it');
select tests.clear_authentication();
select ok(not private.can_view_work('50000000-0000-4000-a000-000000000001'), 'a guest does not, so no file link can be signed');
select ok(public.showcase_work('50000000-0000-4000-a000-000000000001') is null, '… nor on the showcase page');
select results_eq($$ select count(*)::int from public.global_search('Есиль') where section = 'works' $$, array[0], '… nor in the search');
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from public.reports $$, array[0], 'the author never reads who reported');

-- C. A reporter deletes the account while the report is open
select tests.authenticate_as_service_role();
update public.reports set reporter_id = null where target_id = '50000000-0000-4000-a000-000000000001';
select tests.authenticate_as('zavuch');
select lives_ok($$ update public.reports set status = 'dismissed' where target_id = '50000000-0000-4000-a000-000000000001' and status = 'open' $$,
                'the school_admin still closes it');
select tests.clear_authentication();
select ok(public.showcase_work('50000000-0000-4000-a000-000000000001') is not null, '… and the work is public again');

-- D. Two items, one kept: the hold follows the open reports of its own work only
select tests.authenticate_as('dana');
select lives_ok($$ insert into public.reports (target_type, target_id, reason) values
                   ('work', '50000000-0000-4000-a000-000000000001', 'spam'), ('work', '50000000-0000-4000-a000-000000000006', 'spam') $$, 'two works are reported');
select tests.authenticate_as('zavuch');
select lives_ok($$ update public.reports set status = 'dismissed' where target_id = '50000000-0000-4000-a000-000000000006' and status = 'open' $$, 'one is kept');
select tests.clear_authentication();
select ok(public.showcase_work('50000000-0000-4000-a000-000000000006') is not null, '… and returns to the showcase');
select ok(public.showcase_work('50000000-0000-4000-a000-000000000001') is null, 'the other stays away until the decision');

-- E. The student takes the work back, changes it and sends it again while the teacher reads the old text (G3)
select tests.authenticate_as_service_role();
insert into public.works (id, type, author_id, school_id, title, body, subject, links, visibility, author_display)
values ('50000000-0000-4000-a000-0000000000a2', 'project', '10000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001',
        'Теплица на солнечной батарее', repeat('Описание проекта. ', 12), 'physics', '[{"url": "https://example.com/plan"}]', 'school', 'name');
update public.works set status = 'submitted', submitted_at = '2026-12-01T10:00:00.123456+05' where id = '50000000-0000-4000-a000-0000000000a2';
select tests.authenticate_as('teacher');
-- what the page holds: the text PostgREST gave it
select set_config('t.read', (select to_json(submitted_at) #>> '{}' from public.works where id = '50000000-0000-4000-a000-0000000000a2'), true);
select tests.authenticate_as('dana');
select lives_ok($$ select public.withdraw_work('50000000-0000-4000-a000-0000000000a2') $$, 'dana takes the work back');
select lives_ok($$ select public.submit_work('50000000-0000-4000-a000-0000000000a2') $$, '… and sends it again');
select tests.authenticate_as('teacher');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-0000000000a2', 'reviewed', 5::smallint, null, false, null,
                    current_setting('t.read')::timestamptz) $$, 'P0001', 'work_changed', 'the old text can no longer be accepted (G3)');
select results_eq($$ select status::text from public.works where id = '50000000-0000-4000-a000-0000000000a2' $$, array['submitted'], '… the work still waits');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-0000000000a2', 'needs_revision', null, 'Нет выводов.', false, null,
                    current_setting('t.read')::timestamptz) $$, 'P0001', 'work_changed', '… nor sent back for what it no longer says');
select set_config('t.read', (select to_json(submitted_at) #>> '{}' from public.works where id = '50000000-0000-4000-a000-0000000000a2'), true);
select lives_ok($$ select * from public.review_work('50000000-0000-4000-a000-0000000000a2', 'reviewed', 5::smallint, null, false, null,
                   current_setting('t.read')::timestamptz) $$, 'the text that was read is accepted');
-- F. Twelve students who are equal in everything the list is ordered by: page by page each of them comes once (G5)
select tests.authenticate_as_service_role();
select tests.create_supabase_user('twin' || n, 'twin' || n || '@binom.test') from generate_series(1, 12) n;
update public.profiles set role = 'student', school_id = '00000000-0000-4000-a000-000000000001', grade = 10, display_name = 'Аружан С.',
  school_verified_at = now(), school_verified_via = 'staff', committee_visible = true
where id in (select tests.get_supabase_uid('twin' || n) from generate_series(1, 12) n);
insert into public.works (type, author_id, school_id, title, body, subject, links, visibility, author_display, status, submitted_at, reviewed_at)
select 'research', tests.get_supabase_uid('twin' || n), '00000000-0000-4000-a000-000000000001', 'Близнец', repeat('Описание работы. ', 12),
       'physics', '[{"url": "https://example.com/plan"}]', 'school', 'name', 'reviewed', now(), now() from generate_series(1, 12) n;
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int, count(distinct r.student_id)::int from generate_series(0, 11) o,
                     lateral public.committee_search(p_query => 'Близнец', p_limit => 1, p_offset => o) r $$,
                  $$ values (12, 12) $$, 'nobody is skipped and nobody comes twice');

-- G. Two deputy heads hide the same work: the author hears it once (G6)
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000002', true, 'Чужие фото.') $$, 'the first hides it');
select lives_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000002', true, 'Реклама.') $$, '… the second one a moment later');
select tests.authenticate_as_service_role();
select results_eq($$ select payload ->> 'reason' from public.notifications where kind = 'work.hidden'
                     and payload ->> 'work_id' = '50000000-0000-4000-a000-000000000002' $$, array['Чужие фото.'], 'one notice, with the first reason');
select results_eq($$ select count(*)::int from public.audit_log where action = 'work.hide'
                     and target_id = '50000000-0000-4000-a000-000000000002' $$, array[2], '… and both are in the log');
select * from finish();
rollback;
