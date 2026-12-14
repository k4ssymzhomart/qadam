begin;
select plan(8);
select tests.clear_authentication();
select throws_ok($$ select count(*) from public.analytics_events $$, '42501', null, 'guests cannot read analytics');
select throws_ok($$ insert into public.analytics_events (event) values ('portal_viewed') $$, '42501', null, 'guests cannot write analytics');
select tests.authenticate_as('aru');
select throws_ok($$ select count(*) from public.analytics_events $$, '42501', null, 'students cannot read analytics');
select throws_ok($$ insert into public.analytics_events (event) values ('app_opened') $$, '42501', null, 'students cannot write analytics');
select public.touch_activity();
select public.touch_activity();
select tests.authenticate_as_service_role();
select is((select count(*)::int from public.activity_days
           where user_id = '10000000-0000-4000-a000-000000000005' and day = (now() at time zone 'Asia/Almaty')::date),
          1, 'touch_activity keeps one row per user per Almaty day');
select lives_ok($$ insert into public.analytics_events (event, props) values ('portal_viewed', '{"segment": "student"}') $$,
                'the service role writes events');
select throws_ok($$ insert into public.analytics_events (event) values ('Bad-Name') $$, '23514', null, 'event names are snake_case');
insert into public.analytics_events (event, created_at) values ('app_opened', now() - interval '181 days');
select is((public.run_retention() ->> 'analytics_events')::int, 1, 'run_retention deletes events older than 180 days');
select * from finish();
rollback;
