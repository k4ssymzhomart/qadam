-- P7 hardening migration: contact columns, certificate PDF cache, admin_health, reissue_certificate, guest results.
begin;
select plan(22);
select set_config('t.cert', (select code from public.certificates
                             where recipient_id = '10000000-0000-4000-a000-000000000005' and kind = 'volunteer_hours'), true);
select set_config('t.signup', (select signup_id::text from public.certificates
                               where recipient_id = '10000000-0000-4000-a000-000000000005' and kind = 'volunteer_hours'), true);

-- 1. CAP-A7: email and phone are not readable through the Data API, legal names stay readable for staff (CAP-A6)
select tests.authenticate_as('teacher');
select throws_ok($$ select email from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                 '42501', null, 'teacher cannot read a student''s email');
select throws_ok($$ select phone from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                 '42501', null, 'teacher cannot read a student''s phone');
select results_eq($$ select full_name from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['Сейткали Аружан'], 'teacher still reads the legal name');
select tests.authenticate_as('aru');
select results_eq($$ select (public.export_my_data() -> 'private') ? 'email' $$, array[true],
                  'the student still gets her own email in the data export');
select lives_ok($$ update public.profile_private set notification_prefs = '{"telegram": false, "telegram_muted": []}'
                   where user_id = auth.uid() $$, 'owner still updates her own settings');

-- 2. Cached certificate PDFs: holder, own-school staff and admin only
reset role;
insert into storage.objects (bucket_id, name) values
  ('certificates', '10000000-0000-4000-a000-000000000005/' || current_setting('t.cert') || '/ru.pdf');
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'certificates' $$, array[0],
                  'committee cannot open cached certificate PDFs');
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'certificates' $$, array[0],
                  'a schoolmate cannot open them');
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'certificates' $$, array[1], 'the holder can');
select tests.authenticate_as('teacher');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'certificates' $$, array[1], 'own-school staff can');

-- 3. admin_health
select throws_ok($$ select public.admin_health() $$, '42501', null, 'admin_health is admin-only');
select tests.authenticate_as('admin');
select results_eq($$ select public.admin_health() ?& array['jobs', 'telegram', 'errors_24h', 'server_time'] $$, array[true],
                  'admin gets the health keys');

-- 4. reissue_certificate (US-CERT-04)
select tests.authenticate_as('teacher');
select throws_ok($$ select public.reissue_certificate(current_setting('t.cert'), 'Неверные часы', 2.5) $$, '42501', null,
                 'only the school''s school_admin (or admin) reissues');
select tests.authenticate_as('zavuch');
select set_config('t.new', public.reissue_certificate(current_setting('t.cert'), 'Неверные часы', 2.5), true);
select results_eq($$ select status::text || ':' || coalesce(revoked_reason, '') from public.verify_certificate(current_setting('t.cert')) $$,
                  array['revoked:revoked'], 'the old code verifies as revoked');
select results_eq($$ select status::text || ':' || hours from public.verify_certificate(current_setting('t.new')) $$,
                  array['issued:2.5'], 'the new code is valid with the corrected hours');
select results_eq($$ select sum(hours) from public.hours_ledger where user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array[2.5::numeric], 'the hours ledger follows the correction');
select results_eq($$ select d.hours from public.initiative_signups s, public.signup_details(s.initiative_id) d where s.id = current_setting('t.signup')::uuid and d.signup_id = s.id $$,
                  array[2.5::numeric], 'the signup carries the corrected hours');
select throws_ok($$ select public.reissue_certificate(current_setting('t.cert'), 'Ещё раз') $$, 'P0001', 'invalid_transition',
                 'a revoked certificate cannot be reissued again');
select throws_ok($$ select public.adjust_hours(current_setting('t.signup')::uuid, 3, 'По заявлению ученицы') $$, 'P0001', 'invalid_transition',
                 'the hours do not change beside a valid certificate (G11)');
select public.revoke_certificate(current_setting('t.new'), 'Часы по заявлению');
select lives_ok($$ select public.adjust_hours(current_setting('t.signup')::uuid, 3, 'По заявлению ученицы') $$,
                'P3''s adjust_hours books a later correction (2.5 → 3)');
select set_config('t.new2', public.reissue_certificate(current_setting('t.new'), 'Часы по заявлению', 3), true);
select results_eq($$ select sum(hours) from public.hours_ledger where user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array[3::numeric], 'reissuing with the hours adjust_hours already booked adds nothing (no double count)');
-- 5. Guest hackathon sheet: team size; places by team name only once finished
select tests.clear_authentication();
select results_eq($$ select min_team_size || '-' || max_team_size || ':' || (results is null)::text from public.showcase_hackathons()
                     where id = '40000000-0000-4000-a000-000000000001' $$, array['2-4:true'], 'guests see team size, no results before finishing');
reset role;
update public.hackathons set status = 'in_progress' where id = '40000000-0000-4000-a000-000000000001';
update public.hackathons set status = 'judging' where id = '40000000-0000-4000-a000-000000000001';
update public.hackathons set status = 'finished' where id = '40000000-0000-4000-a000-000000000001';
update public.hackathon_teams set rank = 1 where team_id = '30000000-0000-4000-a000-000000000001';
select tests.clear_authentication();
select results_eq($$ select results from public.showcase_hackathons() where id = '40000000-0000-4000-a000-000000000001' $$,
                  array['[{"team": "Smart Astana", "place": 1}]'::jsonb], 'after finishing guests see places by team name only');
select * from finish();
rollback;
