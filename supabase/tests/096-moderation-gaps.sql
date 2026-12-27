-- P5 gap fills G1, G3, G5 to G10, G12, G13, G16 and G17 and the merge of Δ4's G7 (PROGRESS.md › P5 › Decisions): what a removed account keeps, who still reads a
-- reported work, and that a decision is about the text the teacher has read. Team «Smart Astana»: timur leads, aru and s1 are members; work …0006 is theirs.
begin;
select plan(73);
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
-- G16: words without a letter are a question too
select results_eq($$ select (select count(*)::int from public.committee_search(p_query => q)) from (values (' (( '), (':*'), ('\\\\'), ('%%')) as signs (q) $$,
                  array[0, 0, 0, 0], 'signs without a letter find nobody, not everybody');
select cmp_ok((select count(*)::int from public.committee_search(p_query => ' ')), '>', 0, 'no question lists everybody who is open');

-- G. Two deputy heads hide the same work: the author hears it once (G6)
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000002', true, 'Чужие фото.') $$, 'the first hides it');
select lives_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000002', true, 'Реклама.') $$, '… the second one a moment later');
select tests.authenticate_as_service_role();
select results_eq($$ select payload ->> 'reason' from public.notifications where kind = 'work.hidden'
                     and payload ->> 'work_id' = '50000000-0000-4000-a000-000000000002' $$, array['Чужие фото.'], 'one notice, with the first reason');
select results_eq($$ select count(*)::int from public.audit_log where action = 'work.hide'
                     and target_id = '50000000-0000-4000-a000-000000000002' $$, array[2], '… and both are in the log');

-- H. Two teachers hold the same waiting work: the first decision wins, and going back on it is a step of its own (G7)
select tests.authenticate_as_service_role();
insert into public.works (id, type, author_id, school_id, title, body, subject, links, visibility, author_display)
values ('50000000-0000-4000-a000-0000000000a3', 'project', '10000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001',
        'Солнечные часы во дворе', repeat('Описание проекта. ', 12), 'physics', '[{"url": "https://example.com/plan"}]', 'school', 'name');
update public.works set status = 'submitted', submitted_at = now() where id = '50000000-0000-4000-a000-0000000000a3';
select tests.authenticate_as('teacher');
select lives_ok($$ select * from public.review_work('50000000-0000-4000-a000-0000000000a3', 'reviewed', 5::smallint, null, p_expected => 'submitted') $$,
                'the first teacher accepts it');
select tests.authenticate_as('zavuch');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-0000000000a3', 'needs_revision', null, 'Доработай.', p_expected => 'submitted') $$,
                 'P0001', 'not_reviewable', 'a second one, who saw it waiting, cannot send it back any more (G7)');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-0000000000a3', 'reviewed', 3::smallint, null, true, p_expected => 'submitted') $$,
                 'P0001', 'not_reviewable', '… nor change the mark by way of a defence');
select results_eq($$ select status::text, last_grade::int from public.works where id = '50000000-0000-4000-a000-0000000000a3' $$, $$ values ('reviewed', 5) $$,
                  '… and the first decision stands');
select lives_ok($$ select * from public.review_work('50000000-0000-4000-a000-0000000000a3', 'needs_revision', null, 'Доработай.', p_expected => 'reviewed') $$,
                'who saw it accepted can still open it again');

-- I. A report that is still open keeps the hold, whoever shows the work again (G8)
select tests.authenticate_as('dana');
select lives_ok($$ insert into public.reports (target_type, target_id, reason) values ('work', '50000000-0000-4000-a000-000000000006', 'personal_data') $$,
                'a public work is reported');
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000006', true, 'Телефон в файле.') $$, 'the school_admin hides it');
select lives_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000006', false) $$, '… and shows it again without closing the report');
select tests.clear_authentication();
select ok(public.showcase_work('50000000-0000-4000-a000-000000000006') is null, '… guests do not get it yet');
select tests.authenticate_as('zavuch');
select lives_ok($$ update public.reports set status = 'dismissed' where target_id = '50000000-0000-4000-a000-000000000006' and status = 'open' $$, 'the report is closed');
select tests.clear_authentication();
select ok(public.showcase_work('50000000-0000-4000-a000-000000000006') is not null, '… now they do');

-- J. Nobody reads who has reported, also not the deputy head whose own action it is about (G9)
select tests.authenticate_as('dana');
select lives_ok($$ insert into public.reports (target_type, target_id, reason, details)
                   values ('initiative', '20000000-0000-4000-a000-000000000001', 'bullying', 'На меня кричали') $$, 'dana reports an action');
select results_eq($$ select details from public.reports where target_type = 'initiative' and target_id = '20000000-0000-4000-a000-000000000001'
                     and details is not null $$, array['На меня кричали'], 'she reads her own report');
select tests.authenticate_as('zavuch');
select results_eq($$ select details from public.reports where target_type = 'initiative' and target_id = '20000000-0000-4000-a000-000000000001'
                     and details is not null $$, array['На меня кричали'], 'the school_admin reads what was written');
select throws_ok($$ select reporter_id from public.reports $$, '42501', null, '… but not by whom');
select throws_ok($$ select id from public.reports where reporter_id = '10000000-0000-4000-a000-000000000007' $$, '42501', null, '… nor by asking for a person');
select tests.authenticate_as('admin');
select throws_ok($$ select reporter_id from public.reports $$, '42501', null, 'the admin neither');

-- K. Files are opened by their path; listing them is for who edits the work (G10)
reset role;
insert into storage.objects (bucket_id, name) values
  ('work-files', '50000000-0000-4000-a000-000000000001/cover-g10.png'), ('work-files', '50000000-0000-4000-a000-000000000005/draft-g10.pdf');
update public.works set cover_path = '50000000-0000-4000-a000-000000000001/cover-g10.png' where id = '50000000-0000-4000-a000-000000000001';
update public.reports set status = 'dismissed' where target_id = '50000000-0000-4000-a000-000000000001' and status = 'open';
select tests.authenticate_as('committee');
select set_config('storage.operation', 'storage.object.sign', true);
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files' and name like '%-g10.%' $$, array[1],
                  'a committee gets a link to the cover of a work it may read');
select set_config('storage.operation', 'storage.object.list_v2', true);
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files' $$, array[0], '… but no list of works');
select set_config('storage.operation', 'storage.object.list', true);
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files' $$, array[0], '… in either way of asking');
select tests.clear_authentication();
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'work-files' $$, array[0], 'a guest gets none either');
select tests.authenticate_as('aru');
select results_eq($$ select name from storage.objects where bucket_id = 'work-files' and name like '%-g10.%' $$,
                  array['50000000-0000-4000-a000-000000000005/draft-g10.pdf'], 'the author lists the files of the own draft');
select set_config('storage.operation', '', true);

-- L. «Ученики ждут подтверждения»: who was told «не наш ученик» waits for nobody (G12)
select tests.authenticate_as_service_role();
select tests.create_supabase_user('stranger_g12', 'stranger-g12@example.test');
update public.profiles set role = 'student', school_id = '00000000-0000-4000-a000-000000000001', grade = 9, onboarded_at = now()
  where id = tests.get_supabase_uid('stranger_g12');
select tests.authenticate_as('zavuch');
select set_config('t.waiting', public.stats('00000000-0000-4000-a000-000000000001') ->> 'unverified_students', true);
select lives_ok($$ select public.verify_student_membership(tests.get_supabase_uid('stranger_g12'), false) $$, 'the school answers «не наш ученик»');
select results_eq($$ select current_setting('t.waiting')::int - (public.stats('00000000-0000-4000-a000-000000000001') ->> 'unverified_students')::int $$,
                  array[1], 'the number of waiting students goes down by one');

-- M. Staff find public works of other schools; there is no review screen for those, so the address is the one of the showcase (G13)
select tests.authenticate_as_service_role();
insert into public.schools (id, slug, name_ru, name_kk, name_en, city)
values ('00000000-0000-4000-a000-0000000000d3', 'g13', 'Другая школа', 'Басқа мектеп', 'Another school', 'Астана');
select tests.create_supabase_user('author_g13', 'author-g13@example.test');
update public.profiles set role = 'student', school_id = '00000000-0000-4000-a000-0000000000d3', grade = 10, onboarded_at = now()
  where id = tests.get_supabase_uid('author_g13');
insert into public.works (id, type, author_id, school_id, title, body, subject, links, visibility, author_display)
values ('50000000-0000-4000-a000-0000000000d3', 'research', tests.get_supabase_uid('author_g13'), '00000000-0000-4000-a000-0000000000d3',
        'Есиль зимой', repeat('Описание работы. ', 12), 'ecology', '[{"url": "https://example.com/data"}]', 'public', 'anonymous');
update public.works set status = 'submitted', submitted_at = now() where id = '50000000-0000-4000-a000-0000000000d3';
update public.works set status = 'reviewed', reviewed_at = now(), last_grade = 5 where id = '50000000-0000-4000-a000-0000000000d3';
select tests.authenticate_as('teacher');
select results_eq($$ select url from public.global_search('Есиль', array['works']) order by url $$,
                  array['/explore/works/50000000-0000-4000-a000-0000000000d3', '/projects/50000000-0000-4000-a000-000000000001'],
                  'a teacher is led to the showcase for the work of another school, and to the own one as before');
select tests.authenticate_as('timur');
select results_eq($$ select url from public.global_search('Есиль', array['works']) order by url $$,
                  array['/projects/50000000-0000-4000-a000-000000000001', '/projects/50000000-0000-4000-a000-0000000000d3'], 'students open both in the app');

-- N. The links of a work for the school: a committee opens its files and learns only that there are links (G17)
select tests.authenticate_as_service_role();
update public.profiles set committee_visible = true where id = '10000000-0000-4000-a000-000000000005';
insert into public.works (id, type, author_id, school_id, title, body, subject, links, visibility, author_display)
values ('50000000-0000-4000-a000-0000000000e7', 'project', '10000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001',
        'Видео опыта', repeat('Описание работы. ', 12), 'physics', '[{"url": "https://example.com/g17"}]', 'school', 'name'),
       ('50000000-0000-4000-a000-0000000000e8', 'project', '10000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001',
        'Без ссылок', repeat('Описание работы. ', 12), 'physics', '[]', 'school', 'name');
insert into public.work_files (work_id, storage_path, file_name, mime_type, size_bytes)
values ('50000000-0000-4000-a000-0000000000e8', '50000000-0000-4000-a000-0000000000e8/g17.pdf', 'g17.pdf', 'application/pdf', 1000);
update public.works set status = 'submitted', submitted_at = now() where id in ('50000000-0000-4000-a000-0000000000e7', '50000000-0000-4000-a000-0000000000e8');
update public.works set status = 'reviewed', reviewed_at = now() where id in ('50000000-0000-4000-a000-0000000000e7', '50000000-0000-4000-a000-0000000000e8');
create function pg_temp.links_of(p_work uuid) returns text language sql as
  $f$ select (w -> 'links')::text || ' ' || (w ->> 'links_withheld') from public.get_work(p_work) w $f$;
select tests.authenticate_as('committee');
select is(pg_temp.links_of('50000000-0000-4000-a000-0000000000e7'), '[] true', 'a committee learns that a work for the school has links, not which');
select is(pg_temp.links_of('50000000-0000-4000-a000-0000000000e8'), '[] false', '… and that another one has none');
select is(pg_temp.links_of('50000000-0000-4000-a000-0000000000d3'), '[{"url": "https://example.com/data"}] false', 'those of a public work it opens');
select tests.authenticate_as('dana');
select is(pg_temp.links_of('50000000-0000-4000-a000-0000000000e7'), '[{"url": "https://example.com/g17"}] false', 'a schoolmate opens the links as before');
select tests.authenticate_as('teacher');
select is(pg_temp.links_of('50000000-0000-4000-a000-0000000000e7'), '[{"url": "https://example.com/g17"}] false', '… and so does a teacher');
select tests.authenticate_as('aru');
select is(pg_temp.links_of('50000000-0000-4000-a000-0000000000e7'), '[{"url": "https://example.com/g17"}] false', '… and the author');
select * from finish();
rollback;
