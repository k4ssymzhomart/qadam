-- Δ7 (docs/03 §6.7): claim_job, enqueue_notifications, claim_telegram_batch, finish_hackathon.
begin;
select plan(30);

-- 1. Server-only functions
select ok(not has_function_privilege('authenticated', 'public.claim_telegram_batch(int)', 'execute'), 'authenticated cannot claim Telegram rows');
select ok(not has_function_privilege('anon', 'public.claim_telegram_batch(int)', 'execute'), 'guests cannot claim Telegram rows');
select ok(not has_function_privilege('authenticated', 'public.claim_job(text, interval)', 'execute'), 'authenticated cannot claim jobs');
select ok(not has_function_privilege('authenticated', 'public.enqueue_notifications(uuid[], text, jsonb, text)', 'execute'),
          'authenticated cannot enqueue notifications');
select ok(has_function_privilege('service_role', 'public.claim_telegram_batch(int)', 'execute'), 'the secret key can claim');

-- 2. claim_job: at most once per period
select tests.authenticate_as_service_role();
select is(public.claim_job('test_task', interval '1 hour'), true, 'first claim runs the task');
select is(public.claim_job('test_task', interval '1 hour'), false, 'a second tick in the same period is a no-op');
reset role;
update private.job_runs set last_run_at = now() - interval '2 hours' where task = 'test_task';
select tests.authenticate_as_service_role();
select is(public.claim_job('test_task', interval '1 hour'), true, 'runs again once the period has passed');
select throws_ok($$ select public.claim_job('Bad Task!', interval '1 hour') $$, '22023', 'invalid_input', 'task names are validated');

-- 3. enqueue_notifications goes through private.notify (Telegram only for linked users)
reset role;
insert into public.telegram_links (user_id, telegram_user_id, chat_id) values
  ('10000000-0000-4000-a000-000000000005', 7000000005, 7000000005),   -- aru (student)
  ('10000000-0000-4000-a000-000000000002', 7000000002, 7000000002),   -- zavuch (school_admin)
  ('10000000-0000-4000-a000-000000000003', 7000000003, 7000000003);   -- teacher
select tests.authenticate_as_service_role();
select is(public.enqueue_notifications(
            array['10000000-0000-4000-a000-000000000005', '10000000-0000-4000-a000-000000000007',
                  '00000000-0000-4000-a000-00000000dead']::uuid[],
            'initiative.reminder', jsonb_build_object('title', 'Субботник', 'starts_at', (((now() at time zone 'Asia/Almaty')::date + 1) + time '09:00') at time zone 'Asia/Almaty'), '/me/qr'),   -- relative to the pinned clock, never the wall clock
          2, 'one row per existing user; unknown ids are ignored');
reset role;
select results_eq($$ select telegram_status from public.notifications
                     where kind = 'initiative.reminder' and user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['pending'], 'linked user: queued for Telegram');
select results_eq($$ select telegram_status from public.notifications
                     where kind = 'initiative.reminder' and user_id = '10000000-0000-4000-a000-000000000007' $$,
                  array['skipped'], 'unlinked user: in-app only');

-- 4. claim_telegram_batch: quiet hours, batched kinds, in-app-only kinds, staleness, throttle
do $$
begin
  perform private.notify('10000000-0000-4000-a000-000000000005', 'signup.registered', '{"title": "Субботник"}', '/volunteer');
  perform private.notify('10000000-0000-4000-a000-000000000005', 'initiative.new', '{"title": "Сбор книг"}', '/volunteer');
  perform private.notify('10000000-0000-4000-a000-000000000005', 'report.resolved', '{}', null);
  perform private.notify('10000000-0000-4000-a000-000000000002', 'report.new', '{"reason": "bullying"}', '/teacher/school?view=reports');
  perform private.notify('10000000-0000-4000-a000-000000000002', 'report.new', '{"reason": "spam"}', '/teacher/school?view=reports');
end $$;
select set_config('qadam.now', (((now() at time zone 'Asia/Almaty')::date + time '23:30') at time zone 'Asia/Almaty')::text, true);
select tests.authenticate_as_service_role();
select results_eq($$ select kind || ':' || coalesce(payload ->> 'reason', '') from public.claim_telegram_batch(50) $$,
                  array['report.new:bullying'], 'quiet hours: only a bullying report goes out');
reset role;
select set_config('qadam.now', (((now() at time zone 'Asia/Almaty')::date + time '12:00') at time zone 'Asia/Almaty')::text, true);
select tests.authenticate_as_service_role();
select results_eq($$ select kind from public.claim_telegram_batch(50) order by kind $$,
                  array['initiative.reminder', 'report.new', 'signup.registered'],
                  'daytime: transactional rows go out; batched kinds wait for the daily task');
select results_eq($$ select count(*)::int from public.claim_telegram_batch(50) $$, array[0], 'claimed rows are never returned twice');
reset role;
select results_eq($$ select telegram_status from public.notifications
                     where kind = 'initiative.new' and user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['pending'], 'batched kind stays pending for the daily task');
select results_eq($$ select telegram_status from public.notifications
                     where kind = 'report.resolved' and user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['skipped'], 'in-app-only kind is marked skipped');
insert into public.notifications (user_id, kind, payload, link, telegram_status, created_at)
values ('10000000-0000-4000-a000-000000000005', 'signup.promoted', '{"title": "Старое"}', '/volunteer', 'pending', now() - interval '3 days');
select private.notify('10000000-0000-4000-a000-000000000005', 'initiative.reminder',
  jsonb_build_object('title', 'Прошло', 'starts_at', current_setting('qadam.now')::timestamptz - interval '1 hour'), '/me/qr');
insert into public.notifications (user_id, kind, payload, telegram_status, telegram_sent_at)
select '10000000-0000-4000-a000-000000000003', 'work.submitted', '{"title": "W"}', 'sent',
       current_setting('qadam.now')::timestamptz - interval '10 minutes'
from generate_series(1, 3);
select private.notify('10000000-0000-4000-a000-000000000003', 'work.submitted', '{"title": "W4"}', '/teacher/reviews');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int from public.claim_telegram_batch(50) $$, array[0],
                  'stale rows, expired reminders and a 4th new work within the hour are not sent now');
reset role;
select results_eq($$ select count(*)::int from public.notifications
                     where user_id = '10000000-0000-4000-a000-000000000005' and telegram_status = 'skipped'
                       and (kind = 'signup.promoted' or payload ->> 'title' = 'Прошло') $$,
                  array[2], 'stale row and expired reminder are marked skipped');
select set_config('qadam.now', (((now() at time zone 'Asia/Almaty')::date + time '13:30') at time zone 'Asia/Almaty')::text, true);
select tests.authenticate_as_service_role();
select results_eq($$ select kind from public.claim_telegram_batch(50) $$, array['work.submitted'],
                  'the held work notification goes out in the next hour');

-- 5. finish_hackathon (US-HACK-05)
select tests.authenticate_as('timur');
select lives_ok($$ select public.submit_hackathon_materials('40000000-0000-4000-a000-000000000001',
                    '30000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-000000000006') $$,
                'team lead submits final materials');
select tests.authenticate_as('zavuch');
select public.set_hackathon_status('40000000-0000-4000-a000-000000000001', 'in_progress');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001', '{}') $$, 'P0001', 'invalid_transition',
                 'finishing needs the judging status');
select public.set_hackathon_status('40000000-0000-4000-a000-000000000001', 'judging');
select tests.authenticate_as('aru');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001', '{}') $$, '42501', null,
                 'students cannot finish a hackathon');
select tests.authenticate_as('teacher_pending');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001', '{}') $$, '42501', null,
                 'a pending teacher has no staff powers (NULL-gotcha regression)');
select tests.authenticate_as('zavuch');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001',
                    '{"1": "30000000-0000-4000-a000-000000000002"}') $$, '22023', 'invalid_input',
                 'a place needs a registered team with a final submission');
select results_eq($$ select (public.finish_hackathon('40000000-0000-4000-a000-000000000001',
                      '{"1": "30000000-0000-4000-a000-000000000001"}') ->> 'issued')::int $$,
                  array[6], 'finish issues 3 hackathon + 3 award certificates');
select results_eq($$ select h.status::text || ':' || ht.rank from public.hackathons h
                     join public.hackathon_teams ht on ht.hackathon_id = h.id
                     where h.id = '40000000-0000-4000-a000-000000000001' and ht.team_id = '30000000-0000-4000-a000-000000000001' $$,
                  array['finished:1'], 'status finished, place 1 stored');
select results_eq($$ select count(*)::int from public.certificates
                     where hackathon_id = '40000000-0000-4000-a000-000000000001' and kind = 'award' and snapshot ->> 'place' = '1' $$,
                  array[3], 'award certificates carry the place in the snapshot');
select results_eq($$ select (public.finish_hackathon('40000000-0000-4000-a000-000000000001',
                      '{"1": "30000000-0000-4000-a000-000000000001"}') ->> 'issued')::int $$,
                  array[0], 'finishing twice issues nothing new');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001', '{}') $$, 'P0001', 'invalid_transition',
                 'results cannot change after finishing');
select * from finish();
rollback;
