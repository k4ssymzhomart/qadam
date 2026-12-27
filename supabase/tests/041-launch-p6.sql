-- Δ6 · P6 · docs/04 §8.2: DB-C (issuing), DB-R (redeeming), DB-A (running the campaign) [L1–L6, ROLE5, D5]
-- DB-C13 is 045; DB-R17 (two sessions at once) is LT-1 and the race in scripts/rls-smoke.ts.
begin;
select plan(136);

-- Fixtures ---------------------------------------------------------------------------------------------------
insert into public.schools (id, slug, name_ru, name_kk, name_en, city)
values ('00000000-0000-4000-a000-000000000002', 'other', 'Другая школа', 'Басқа мектеп', 'Other School', 'Алматы');

-- These helpers run as postgres whoever is signed in: they build people and campaigns and read rows past RLS.
create function pg_temp.person(p_key text, p_email text, p_confirmed boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := tests.create_supabase_user(p_key, p_email);
begin
  if p_confirmed then update auth.users set email_confirmed_at = now() where id = v; end if;
  return v;
end $$;
create function pg_temp.student(p_key text, p_email text default null, p_confirmed boolean default true,
  p_school uuid default '00000000-0000-4000-a000-000000000001') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := pg_temp.person(p_key, coalesce(p_email, p_key || '@launch.test'), p_confirmed);
begin
  update public.profile_private set first_name = 'Имя-' || p_key, last_name = 'Фамилия' where user_id = v;
  update public.profiles set role = 'student', school_id = p_school, grade = 7, onboarded_at = now(),
    school_verified_at = now(), school_verified_via = 'join_code' where id = v;
  return v;
end $$;
create function pg_temp.campaign(p_slug text, p_status public.campaign_status default 'live', p_max int default 100) returns uuid
language sql security definer set search_path = '' as $$
  insert into public.campaigns (slug, school_id, title, status, registration_starts_at, registration_ends_at, redeem_starts_at,
                                redeem_ends_at, max_coupons)
  values (p_slug, '00000000-0000-4000-a000-000000000001', 'Кампания ' || p_slug, p_status, now() - interval '1 hour',
          now() + interval '1 day', now() - interval '1 hour', now() + interval '1 day', p_max)
  returning id $$;
create function pg_temp.grant_scan(p_key text, p_slug text, p_expires timestamptz default now() + interval '1 day') returns uuid
language sql security definer set search_path = '' as $$
  insert into public.coordinator_grants (user_id, scope, campaign_id, expires_at)
  select tests.get_supabase_uid(p_key), 'campaign', c.id, p_expires from public.campaigns c where c.slug = p_slug returning id $$;
create function pg_temp.camp(p_slug text) returns public.campaigns
language sql security definer set search_path = '' as $$ select c from public.campaigns c where c.slug = p_slug $$;
create function pg_temp.coupon(p_key text, p_slug text) returns public.coupons
language sql security definer set search_path = '' as $$
  select k from public.coupons k join public.campaigns c on c.id = k.campaign_id
  where c.slug = p_slug and k.user_id = tests.get_supabase_uid(p_key) $$;
create function pg_temp.last_scan(p_key text) returns public.coupon_scans
language sql security definer set search_path = '' as $$
  select s from public.coupon_scans s where s.scanned_by = tests.get_supabase_uid(p_key) order by s.id desc limit 1 $$;
create function pg_temp.claim(p_key text, p_slug text) returns text        -- claims as that person, then steps back to postgres
language plpgsql as $$
begin
  perform tests.authenticate_as(p_key);
  perform public.issue_launch_coupon(p_slug);
  reset role;
  return (pg_temp.coupon(p_key, p_slug)).token;
end $$;
create function pg_temp.scan(p_code text) returns text                      -- «result/reason», as the person signed in
language sql as $$ select r.result::text || coalesce('/' || r.reason, '') from public.redeem_coupon(p_code) r $$;
create function pg_temp.keys(p_slug text) returns int
language sql security definer set search_path = '' as $$
  select count(*)::int from private.coupon_claim_keys k join public.campaigns c on c.id = k.campaign_id where c.slug = p_slug $$;
create function pg_temp.scans(p_slug text) returns int
language sql security definer set search_path = '' as $$
  select count(*)::int from public.coupon_scans s join public.campaigns c on c.id = s.campaign_id where c.slug = p_slug $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- A. Issuing (DB-C) -------------------------------------------------------------------------------------------
select pg_temp.campaign('fair');
select set_config('role', 'authenticated', true), set_config('request.jwt.claims', '', true);
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, '42501', 'not_authenticated', 'C01: no session, no coupon');
reset role;

select pg_temp.student('c02', null, false);
select tests.authenticate_as('c02');
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, 'P0001', 'account_not_confirmed', 'C02: an unconfirmed address');
reset role;

select pg_temp.student('c03', 'c03@gmail.com', false);
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
values ('google-c03', tests.get_supabase_uid('c03'), '{"email": "c03@gmail.com", "email_verified": true}', 'google', now(), now());
select tests.authenticate_as('c03');
select lives_ok($$ select * from public.issue_launch_coupon('fair') $$, 'C03: a verified Google identity confirms the account');
reset role;

select pg_temp.person('c04a', 'c04a@launch.test');
select tests.authenticate_as('c04a');
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, 'P0001', 'not_eligible', 'C04: not onboarded');
select tests.authenticate_as('teacher');
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, 'P0001', 'not_eligible', 'C04: a teacher');
reset role;
select pg_temp.student('c04c', null, true, '00000000-0000-4000-a000-000000000002');
select tests.authenticate_as('c04c');
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, 'P0001', 'not_eligible', 'C04: a student of another school');
reset role;
select pg_temp.student('c04d');
select tests.authenticate_as('teacher');
select public.verify_student_membership(tests.get_supabase_uid('c04d'), false);
select tests.authenticate_as('c04d');
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, 'P0001', 'not_eligible', 'G1: an account the school has refused');
select tests.authenticate_as('teacher');
select public.verify_student_membership(tests.get_supabase_uid('c04d'), true);
select tests.authenticate_as('c04d');
select lives_ok($$ select * from public.issue_launch_coupon('fair') $$, 'G1: confirmed again, the same account gets one');
reset role;

select pg_temp.student('c05');
select set_config('t.issued', (pg_temp.camp('fair')).issued_count::text, true);
select set_config('t.c05', pg_temp.claim('c05', 'fair'), true);
select ok((pg_temp.coupon('c05', 'fair')).token ~ '^[A-Za-z0-9_-]{22}$' and (pg_temp.coupon('c05', 'fair')).short_code ~ '^[0-9A-HJKMNP-TV-Z]{8}$',
          'C05: the coupon has a token and a backup code');
select is((pg_temp.coupon('c05', 'fair')).is_test, true, 'C05: a rehearsal coupon is a test coupon');
select is((pg_temp.camp('fair')).issued_count, current_setting('t.issued')::int + 1, 'C05: it counts once');
select is((select count(*)::int from private.coupon_claim_keys k where k.coupon_id = (pg_temp.coupon('c05', 'fair')).id and k.is_test), 1,
          'C05: the claim key is written, marked as a test key');
select is((select count(*)::int from public.notifications n where n.user_id = tests.get_supabase_uid('c05') and n.kind = 'coupon.issued'), 1,
          'C05: the student is told');
select tests.authenticate_as('c05');
select results_eq($$ select token from public.issue_launch_coupon('fair') $$, array[current_setting('t.c05')], 'C06: the second call returns the same coupon');
reset role;
select is((pg_temp.camp('fair')).issued_count, current_setting('t.issued')::int + 1, 'C06: and does not count again');

select pg_temp.student('c07a', 'a.i.g+x@gmail.com'), pg_temp.student('c07b', 'aig@googlemail.com');
select pg_temp.claim('c07a', 'fair');
select tests.authenticate_as('c07b');
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, 'P0001', 'duplicate_identity', 'C07: one mailbox, one coupon');
reset role;

select pg_temp.student('c08', 'someone@mailinator.com');
select tests.authenticate_as('c08');
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, 'P0001', 'email_domain_blocked', 'C08: a disposable inbox');
select tests.clear_authentication();
select results_eq($$ select public.email_domain_allowed('X@MailInator.com'), public.email_domain_allowed('aru@gmail.com') $$,
                  $$ values (false, true) $$, 'C08: a guest can ask before any email is sent');
select throws_ok($$ select * from private.blocked_email_domains $$, '42501', null, 'C08: nobody reads the list itself');
reset role;

select pg_temp.campaign('one', 'live', 1);
select pg_temp.student('c09a'), pg_temp.student('c09b');
select pg_temp.claim('c09a', 'one');
select tests.authenticate_as('c09b');
select throws_ok($$ select * from public.issue_launch_coupon('one') $$, 'P0001', 'out_of_stock', 'C09: the stock is out');
reset role;

select pg_temp.campaign('early'), pg_temp.campaign('late'), pg_temp.campaign('paused'), pg_temp.campaign('stopped'), pg_temp.campaign('draft', 'draft');
update public.campaigns set registration_starts_at = now() + interval '1 hour' where slug = 'early';
update public.campaigns set registration_ends_at = now() - interval '1 minute' where slug = 'late';
update public.campaigns set issuance_paused = true where slug = 'paused';
update public.campaigns set status = 'closed' where slug = 'stopped';
select pg_temp.student('c10');
select tests.authenticate_as('c10');
select throws_ok($$ select * from public.issue_launch_coupon('early') $$, 'P0001', 'campaign_closed', 'C10: before the window');
select throws_ok($$ select * from public.issue_launch_coupon('late') $$, 'P0001', 'campaign_closed', 'C10: after the window');
select throws_ok($$ select * from public.issue_launch_coupon('paused') $$, 'P0001', 'campaign_closed', 'C10: paused');
select throws_ok($$ select * from public.issue_launch_coupon('stopped') $$, 'P0001', 'campaign_closed', 'C10: stopped');
select throws_ok($$ select * from public.issue_launch_coupon('draft') $$, 'P0001', 'campaign_closed', 'C10: still a draft');
select throws_ok($$ select * from public.issue_launch_coupon('nowhere') $$, 'P0002', 'campaign_not_found', 'an unknown campaign');
reset role;

select pg_temp.student('c11');
select tests.authenticate_as('c11');
do $$ begin for i in 1..20 loop perform public.issue_launch_coupon('fair'); end loop; end $$;
select throws_ok($$ select * from public.issue_launch_coupon('fair') $$, 'PT429', 'rate_limited', 'C11: the 21st call in ten minutes');
reset role;

select pg_temp.campaign('strict');
update public.campaigns set require_telegram = true where slug = 'strict';
select pg_temp.student('c12');
select tests.authenticate_as('c12');
select throws_ok($$ select * from public.issue_launch_coupon('strict') $$, 'P0001', 'telegram_required', 'C12: strict mode without a link');
reset role;
insert into public.telegram_links (user_id, telegram_user_id, chat_id) values (tests.get_supabase_uid('c12'), 777012, 777012);
select pg_temp.claim('c12', 'strict');
select is((select array_agg(k.key_kind order by k.key_kind) from private.coupon_claim_keys k where k.coupon_id = (pg_temp.coupon('c12', 'strict')).id),
          array['email', 'telegram'], 'C12: with a link both keys are claimed');

select pg_temp.person('c14', 'c14@gmail.com', false);
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
values ('google-c14', tests.get_supabase_uid('c14'), '{"email": "c14@gmail.com", "email_verified": true}', 'google', now(), now());
select tests.authenticate_as('c14');
select public.complete_onboarding('student', 'Айгерим', 'Нурлан', p_grade => 9::smallint, p_campaign_slug => 'fair',
                                  p_school_id => '00000000-0000-4000-a000-000000000001', p_accept_terms => true);
reset role;
select results_eq($$ select p.onboarded_at is not null, p.school_verified_via, pp.signup_campaign_id = (pg_temp.camp('fair')).id
                     from public.profiles p join public.profile_private pp on pp.user_id = p.id
                     where p.id = tests.get_supabase_uid('c14') $$,
                  $$ values (true, 'campaign'::text, true) $$, 'C14: the launch form onboards through the campaign');
select is((pg_temp.coupon('c14', 'fair')).status::text, 'active', 'C14: and the coupon is there at once');

select pg_temp.person('c15', 'c15@launch.test');
select tests.authenticate_as('c15');
select lives_ok($$ select public.complete_onboarding('student', 'Данияр', 'Сеит', p_grade => 8::smallint, p_campaign_slug => 'one',
                     p_school_id => '00000000-0000-4000-a000-000000000001', p_accept_terms => true) $$, 'C15: out of stock never blocks onboarding');
select throws_ok($$ select * from public.issue_launch_coupon('one') $$, 'P0001', 'out_of_stock', 'C15: the explicit call names the reason');
reset role;

select pg_temp.person('c16', 'c16@launch.test');
select tests.authenticate_as('c16');
select public.complete_onboarding('student', 'Томирис', 'Абай', p_grade => 10::smallint, p_campaign_slug => 'early',
                                  p_school_id => '00000000-0000-4000-a000-000000000001', p_accept_terms => true);
reset role;
select results_eq($$ select p.onboarded_at is not null, p.school_verified_at is null, pp.signup_campaign_id is null
                     from public.profiles p join public.profile_private pp on pp.user_id = p.id
                     where p.id = tests.get_supabase_uid('c16') $$,
                  $$ values (true, true, true) $$, 'C16: before the window only the school is saved');
update public.campaigns set registration_starts_at = now() - interval '1 minute' where slug = 'early';
select is((select pg_temp.claim('c16', 'early') is not null), true, 'C16: when the window opens the same account gets its coupon');

-- B. Redeeming (DB-R) -----------------------------------------------------------------------------------------
select pg_temp.campaign('bar'), pg_temp.campaign('lab');
select pg_temp.student('k1'), pg_temp.student('k2'), pg_temp.student('k3'), pg_temp.student('plain');
select pg_temp.grant_scan('k1', 'bar'), pg_temp.grant_scan('k2', 'bar'), pg_temp.grant_scan('k3', 'lab');
select pg_temp.student('h' || g) from generate_series(1, 9) g;
select set_config('t.h' || g, pg_temp.claim('h' || g, 'bar'), true) from generate_series(1, 9) g;

select tests.authenticate_as('k1');
select results_eq($$ select result::text, reason, redeemed_by_me, holder_first_name, holder_grade, is_test, scan_ref is not null
                     from public.redeem_coupon('https://qadam.example/coupon/' || current_setting('t.h1') || '?utm=x') $$,
                  $$ values ('redeemed', null::text, true, 'Имя-h1', 7::smallint, true, true) $$, 'R01: green, with the first name and the grade');
reset role;
select results_eq($$ select (pg_temp.coupon('h1', 'bar')).status::text, (pg_temp.coupon('h1', 'bar')).redeemed_by, count(*)::int
                     from public.coupon_scans where coupon_id = (pg_temp.coupon('h1', 'bar')).id $$,
                  $$ values ('redeemed', tests.get_supabase_uid('k1'), 1) $$, 'R01: the time and the volunteer are kept, one row in the log');
select is((pg_temp.camp('bar')).redeemed_count, 1, 'R01: counted once');

select tests.authenticate_as('k2');
select results_eq($$ select result::text, redeemed_by_me, holder_first_name, holder_grade, redeemed_by_name
                     from public.redeem_coupon(current_setting('t.h1')) $$,
                  $$ select 'already_used', false, null::text, null::smallint, display_name from public.profiles where id = tests.get_supabase_uid('k1') $$,
                  'R02: another scanner sees red, who gave it out and no holder');
select tests.authenticate_as('k1');
select results_eq($$ select result::text, redeemed_by_me, seconds_since_redeemed < 60, holder_first_name
                     from public.redeem_coupon(current_setting('t.h1')) $$,
                  $$ values ('already_used', true, true, 'Имя-h1') $$, 'R03: my own repeat within a minute');
reset role;
select is((pg_temp.last_scan('k1')).self_repeat, true, 'R03: logged as my own repeat');
update public.coupons set redeemed_at = now() - interval '61 seconds' where id = (pg_temp.coupon('h1', 'bar')).id;
select tests.authenticate_as('k1');
select results_eq($$ select result::text, redeemed_by_me, holder_first_name from public.redeem_coupon(current_setting('t.h1')) $$,
                  $$ values ('already_used', true, null::text) $$, 'R03: after a minute it is an ordinary repeat, without the holder');
reset role;
select is((pg_temp.last_scan('k1')).self_repeat, false, 'R03: and logged as one');

select tests.authenticate_as('plain');
select results_eq($$ select result::text, reason, campaign_title, campaign_id, holder_first_name, redeemed_at from public.redeem_coupon(current_setting('t.h2')) $$,
                  $$ values ('not_authorized', 'no_grant', null::text, null::uuid, null::text, null::timestamptz) $$,
                  'R04: a student without a grant learns nothing');
reset role;
select is((pg_temp.coupon('h2', 'bar')).status::text, 'active', 'R04: and the coupon stays active');

select pg_temp.student('gone'), pg_temp.student('stale');
select pg_temp.grant_scan('gone', 'bar'), pg_temp.grant_scan('stale', 'bar', now() - interval '1 minute');
update public.coordinator_grants set revoked_at = now() where user_id = tests.get_supabase_uid('gone');
select tests.authenticate_as('gone');
select is(pg_temp.scan(current_setting('t.h2')), 'not_authorized/no_grant', 'R05: a revoked grant');
select tests.authenticate_as('stale');
select is(pg_temp.scan(current_setting('t.h2')), 'not_authorized/no_grant', 'R05: an expired grant');
select tests.authenticate_as('k3');
select is(pg_temp.scan(current_setting('t.h2')), 'not_authorized/wrong_campaign', 'R06: a grant for another campaign');

reset role;
select pg_temp.student('council');
select tests.authenticate_as('zavuch');
select public.grant_coordinator(tests.get_supabase_uid('council'), 'school', '00000000-0000-4000-a000-000000000001');
select tests.authenticate_as('council');
select is(pg_temp.scan(current_setting('t.h2')), 'not_authorized/no_grant', 'R07: a school-wide grant does not scan coupons');

select tests.authenticate_as('k1');
select is(pg_temp.scan('AAAAAAAAAAAAAAAAAAAAAA'), 'invalid/unknown_code', 'R08: an unknown token');
reset role;
select results_eq($$ select (pg_temp.last_scan('k1')).campaign_id, (pg_temp.last_scan('k1')).token_prefix, (pg_temp.last_scan('k1')).coupon_id $$,
                  $$ values ((pg_temp.camp('bar')).id, 'AAAAAA'::text, null::uuid) $$, 'R08: attributed to my campaign, six characters kept');

select tests.authenticate_as('zavuch');
select throws_ok($$ select public.void_coupon((pg_temp.coupon('h3', 'bar')).id, '  ') $$, 'P0001', 'reason_required', 'voiding needs a reason');
select lives_ok($$ select public.void_coupon((pg_temp.coupon('h3', 'bar')).id, 'Дубликат аккаунта') $$, 'the school admin voids a coupon');
select tests.authenticate_as('k1');
select is(pg_temp.scan(current_setting('t.h3')), 'invalid/void', 'R09: a void coupon');

reset role;
update public.campaigns set redeem_ends_at = now() - interval '1 second' where slug = 'bar';
select tests.authenticate_as('k1');
select is(pg_temp.scan(current_setting('t.h2')), 'campaign_closed/ended', 'R10: after the buffet window');
reset role;
update public.campaigns set redeem_starts_at = now() + interval '1 hour', redeem_ends_at = now() + interval '1 day' where slug = 'bar';
select tests.authenticate_as('k1');
select is(pg_temp.scan(current_setting('t.h2')), 'campaign_closed/not_started', 'R10: before the buffet window');
reset role;
update public.campaigns set redeem_starts_at = now() - interval '1 hour', status = 'closed' where slug = 'bar';
select tests.authenticate_as('k1');
select is(pg_temp.scan(current_setting('t.h2')), 'campaign_closed/stopped', 'R10: a stopped campaign');
reset role;
update public.campaigns set status = 'live' where slug = 'bar';

update public.coupons set short_code = '0123AB1K' where id = (pg_temp.coupon('h4', 'bar')).id;
select tests.authenticate_as('k1');
select is(pg_temp.scan(' o123-ablk '), 'redeemed', 'R11: a typed code, lower case, with a dash and look-alikes');
reset role;
select is((pg_temp.last_scan('k1')).input_kind, 'short', 'R11: logged as typed');
select tests.authenticate_as('k2');
do $$ begin for i in 1..30 loop perform public.redeem_coupon('0000000' || (i % 10)::text); end loop; end $$;
select throws_ok($$ select * from public.redeem_coupon('00000009') $$, 'PT429', 'rate_limited', 'R12: the 31st typed code in a minute');

select tests.authenticate_as('zavuch');
select is(pg_temp.scan(current_setting('t.h2')), 'not_authorized/no_grant', 'R13: running a campaign is not a right to scan');
select tests.authenticate_as('teacher');
select is(pg_temp.scan(current_setting('t.h2')), 'not_authorized/no_grant', 'R13: neither is teaching');
reset role;
select is((pg_temp.coupon('h2', 'bar')).status::text, 'active', 'R13: the coupon is untouched');
select pg_temp.grant_scan('zavuch', 'bar');
select tests.authenticate_as('zavuch');
select is(pg_temp.scan(current_setting('t.h2')), 'redeemed', 'R13: with a campaign grant the same person redeems');

select tests.clear_authentication();
select throws_ok($$ select * from public.redeem_coupon('AAAAAAAAAAAAAAAAAAAAAA') $$, '42501', null, 'R14: a guest cannot call it');

select tests.authenticate_as('k1');
select is((select count(*)::int from public.coupons), 0, 'R15: a scanner reads no coupons');
select tests.authenticate_as('h5');
select is((select count(*)::int from public.coupons), 1, 'R15: the holder reads their own');
select tests.authenticate_as('plain');
select is((select count(*)::int from public.coupons), 0, 'R15: another student reads none');

reset role;
select pg_temp.claim('k1', 'bar');
select tests.authenticate_as('k1');
select is(pg_temp.scan((pg_temp.coupon('k1', 'bar')).token), 'not_authorized/self_redeem', 'R16: nobody redeems their own coupon');
reset role;
select is((pg_temp.coupon('k1', 'bar')).status::text, 'active', 'R16: it stays active');

-- the redeeming volunteer's account is gone: the repeat is still a plain red, not an error
update public.coupons set redeemed_by = null where id = (pg_temp.coupon('h4', 'bar')).id;
select tests.authenticate_as('k1');
select results_eq($$ select result::text, redeemed_by_me, redeemed_by_name from public.redeem_coupon(current_setting('t.h4')) $$,
                  $$ values ('already_used', false, null::text) $$, 'a coupon whose volunteer deleted the account');
reset role;

-- C. Running the campaign (DB-A) --------------------------------------------------------------------------------
-- A03 probe in test mode
select tests.authenticate_as('zavuch');
select set_config('t.count', (pg_temp.camp('bar')).issued_count::text, true);
select set_config('t.probe', (select token from public.staff_issue_probe_coupon((pg_temp.camp('bar')).id)), true);
select is((pg_temp.camp('bar')).issued_count, current_setting('t.count')::int + 1, 'A03: in a rehearsal a probe counts');
select is(pg_temp.scan(current_setting('t.probe')), 'not_authorized/self_redeem', 'A03: its owner cannot redeem it');
select tests.authenticate_as('k1');
select is(pg_temp.scan(current_setting('t.probe')), 'redeemed', 'A03: a volunteer can');
select tests.authenticate_as('zavuch');
select isnt((select token from public.staff_issue_probe_coupon((pg_temp.camp('bar')).id)), current_setting('t.probe'), 'A03: a new probe replaces the old one');
reset role;
select results_eq($$ select (pg_temp.camp('bar')).issued_count, count(*)::int from public.coupons
                     where user_id = tests.get_supabase_uid('zavuch') and campaign_id = (pg_temp.camp('bar')).id $$,
                  $$ values (current_setting('t.count')::int + 1, 1) $$, 'A03: one probe at a time, counted once');
select is((select count(*)::int from public.coupon_scans where token_prefix is null and coupon_id is null and result = 'redeemed'), 0,
          'A03: the scans of the old probe went with it');
select tests.authenticate_as('zavuch');
select throws_ok($$ select * from public.staff_issue_probe_coupon((pg_temp.camp('one')).id) $$, 'P0001', 'out_of_stock', 'A03: a rehearsal probe respects the stock');
select throws_ok($$ select * from public.staff_issue_probe_coupon((pg_temp.camp('stopped')).id) $$, 'P0001', 'campaign_closed', 'A03: no probe in a stopped campaign');

-- A06 void and reinstate at the cap
select public.void_coupon((pg_temp.coupon('c09a', 'one')).id, 'Ошибка');
select is((pg_temp.camp('one')).issued_count, 0, 'A06: a void coupon returns to the stock');
select throws_ok($$ select public.void_coupon((pg_temp.coupon('c09a', 'one')).id, null, true) $$, '42501', 'forbidden', 'A06: the school does not reinstate');
reset role;
select pg_temp.claim('c09b', 'one');
select tests.authenticate_as('admin');
select throws_ok($$ select public.void_coupon((pg_temp.coupon('c09a', 'one')).id, null, true) $$, 'P0001', 'out_of_stock', 'A06: no reinstating past the stock');
select public.void_coupon((pg_temp.coupon('c09b', 'one')).id, 'Ошибка');
select is(public.void_coupon((pg_temp.coupon('c09a', 'one')).id, null, true)::text, 'active', 'A06: with stock the admin reinstates');
select throws_ok($$ select public.void_coupon((pg_temp.coupon('h1', 'bar')).id, 'Поздно') $$, 'P0001', 'invalid_transition', 'A06: a used coupon cannot be voided');

-- Telemetry: own row, once
reset role;
select set_config('t.ref', (pg_temp.last_scan('k1')).id::text, true);
select tests.authenticate_as('k2');
select public.report_scan_latency(current_setting('t.ref')::bigint, 100);
reset role;
select is((select client_latency_ms from public.coupon_scans where id = current_setting('t.ref')::bigint), null, 'latency: not on someone else''s scan');
select tests.authenticate_as('k1');
select public.report_scan_latency(current_setting('t.ref')::bigint, 420);
select public.report_scan_latency(current_setting('t.ref')::bigint, 999);
select throws_ok($$ select public.report_scan_latency(1, 60001) $$, '22023', 'invalid_input', 'latency: at most a minute');
reset role;
select is((select client_latency_ms from public.coupon_scans where id = current_setting('t.ref')::bigint), 420, 'latency: the first value stays');
select tests.authenticate_as('k1');
select public.report_time_to_coupon((pg_temp.coupon('h5', 'bar')).id, 25000, 'screen');
reset role;
select is((pg_temp.coupon('h5', 'bar')).time_to_coupon_ms, null, 'time to coupon: not on someone else''s coupon');
select tests.authenticate_as('h5');
select public.report_time_to_coupon((pg_temp.coupon('h5', 'bar')).id, 25000, 'screen');
select public.report_time_to_coupon((pg_temp.coupon('h5', 'bar')).id, 90000, 'link');
select throws_ok($$ select public.report_time_to_coupon((pg_temp.coupon('h5', 'bar')).id, 5000, 'elsewhere') $$, '22023', 'invalid_input', 'time to coupon: known sources only');
reset role;
select results_eq($$ select (pg_temp.coupon('h5', 'bar')).time_to_coupon_ms, (pg_temp.coupon('h5', 'bar')).entry_source $$,
                  $$ values (25000, 'screen'::text) $$, 'time to coupon: the first value stays');

-- Help desk and export: no tokens, no addresses
select tests.authenticate_as('zavuch');
select is((select array_agg(k order by k) from (select distinct jsonb_object_keys(x) as k
             from jsonb_array_elements(public.staff_find_coupons((pg_temp.camp('bar')).id, 'имя-h')) x) q),
          array['coupon_id', 'first_name', 'grade', 'is_test', 'issued_at', 'last_initial', 'redeemed_at', 'redeemed_by_name', 'short_code', 'status'],
          'help desk: found by name, without a token or an address');
select is(jsonb_array_length(public.staff_find_coupons((pg_temp.camp('bar')).id, 'h5@launch')), 1, 'help desk: found by the start of the address');
select is(public.staff_find_coupons((pg_temp.camp('bar')).id, 'o123-ab') -> 0 ->> 'first_name', 'Имя-h4', 'help desk: found by the code as it is read aloud');
select is(jsonb_array_length(public.staff_find_coupons((pg_temp.camp('bar')).id, '%%%')), 0, 'help desk: a wildcard is just a character');
select throws_ok($$ select public.staff_find_coupons((pg_temp.camp('bar')).id, 'им') $$, '22023', 'invalid_input', 'help desk: at least three characters');
select is((select array_agg(k order by k) from (select distinct jsonb_object_keys(to_jsonb(e)) as k from public.staff_export_campaign((pg_temp.camp('bar')).id) e) q),
          array['coordinator', 'entry_source', 'holder_grade', 'is_test', 'issued_at', 'redeemed_at', 'short_code', 'status', 'time_to_coupon_ms'],
          'export: no names of holders, no tokens, no addresses');

-- A07 live numbers
select tests.authenticate_as('k1');
select is((select array_agg(k order by k) from jsonb_object_keys(public.campaign_live_stats((pg_temp.camp('bar')).id)) k),
          array['blocked_repeats', 'issued', 'my_redeemed', 'per_coordinator', 'redeemed', 'server_time'], 'A07: a volunteer gets the short set');
select is((public.campaign_live_stats((pg_temp.camp('bar')).id) ->> 'blocked_repeats')::int, 3, 'A07: my own repeats are not blocked repeats');
select is((select bool_or(x ? 'user_id') from jsonb_array_elements(public.campaign_live_stats((pg_temp.camp('bar')).id) -> 'per_coordinator') x), false,
          'A07: and no account ids');
select tests.authenticate_as('plain');
select is(public.campaign_live_stats((pg_temp.camp('bar')).id), null, 'A07: a student gets nothing');
reset role;
update public.coordinator_grants set revoked_at = now() where user_id = tests.get_supabase_uid('zavuch');
select tests.authenticate_as('zavuch');
select ok(public.campaign_live_stats((pg_temp.camp('bar')).id) ?& array['status', 'mode', 'issuance_paused', 'coordinators', 'state', 'max', 'remaining', 'new_accounts', 'scan_ms_p95', 'by_provider'],
          'A07: the school admin gets everything without a scan right');

-- A04 direct writes
with u as (update public.campaigns set max_coupons = 999 where slug = 'bar' returning 1) select is((select count(*)::int from u), 0, 'A04: the school admin edits no settings');
select throws_ok($$ update public.campaigns set mode = 'live' where slug = 'bar' $$, '42501', null, 'A04: nobody writes the mode directly');
select throws_ok($$ update public.campaigns set issued_count = 0 where slug = 'bar' $$, '42501', null, 'A04: nor the counters');
select throws_ok($$ select description from public.campaigns $$, '42501', null, 'A04: the notes are not readable');
select tests.authenticate_as('admin');
with u as (update public.campaigns set max_coupons = 90, redeem_location = '{"ru": "Буфет"}' where slug = 'bar' returning 1) select is((select count(*)::int from u), 1, 'A04: the admin does');
select throws_ok($$ update public.campaigns set issuance_paused = true where slug = 'bar' $$, '42501', null, 'A04: switches go through their function');
reset role;
select is((select details -> 'columns' from public.audit_log where action = 'campaign.update' and target_id = (pg_temp.camp('bar')).id::text order by id desc limit 1),
          '["max_coupons", "redeem_location"]'::jsonb, 'A04: the log names the columns, not the values');

-- A05 switches
select tests.authenticate_as('zavuch');
select is(public.staff_set_campaign_switches((pg_temp.camp('draft')).id, null, 'live') ->> 'status', 'live', 'A05: the school starts');
select is(public.staff_set_campaign_switches((pg_temp.camp('draft')).id, true) ->> 'issuance_paused', 'true', 'A05: pauses');
select is(public.staff_set_campaign_switches((pg_temp.camp('draft')).id, false) ->> 'issuance_paused', 'false', 'A05: resumes');
select is(public.staff_set_campaign_switches((pg_temp.camp('draft')).id, null, 'closed') ->> 'status', 'closed', 'A05: stops');
select throws_ok($$ select public.staff_set_campaign_switches((pg_temp.camp('draft')).id, null, 'live') $$, '42501', 'forbidden', 'A05: and does not reopen');
select tests.authenticate_as('admin');
select is(public.staff_set_campaign_switches((pg_temp.camp('draft')).id, null, 'live') ->> 'status', 'live', 'A05: the admin reopens');

-- A01, A02: reset and the switch to live. A tester whose account is gone leaves a key behind.
reset role;
select set_config('t.h6mail', 'h6@launch.test', true);
delete from auth.users where id = (select tests.get_supabase_uid('h6'));
select ok(exists (select 1 from private.coupon_claim_keys k where k.campaign_id = (pg_temp.camp('bar')).id and k.coupon_id is null), 'A01: the key outlives the account');
select tests.authenticate_as('admin');
select is(public.admin_set_campaign_mode((pg_temp.camp('bar')).id, 'live') ->> 'changed', 'true', 'A02: test to live');
reset role;
select results_eq($$ select (pg_temp.camp('bar')).mode::text, (pg_temp.camp('bar')).live_since is not null, (pg_temp.camp('bar')).issued_count, (pg_temp.camp('bar')).redeemed_count $$,
                  $$ values ('live', true, 0, 0) $$, 'A02: live, from zero');
select results_eq($$ select (select count(*)::int from public.coupons where campaign_id = (pg_temp.camp('bar')).id), pg_temp.scans('bar'), pg_temp.keys('bar') $$,
                  $$ values (0, 0, 0) $$, 'A01: every test coupon, scan and key is gone');
select tests.authenticate_as('admin');
select is(public.admin_set_campaign_mode((pg_temp.camp('bar')).id, 'live') ->> 'changed', 'false', 'A02: a second tap changes nothing');
reset role;
select pg_temp.claim('h5', 'bar'), pg_temp.student('h6again', current_setting('t.h6mail'));
select pg_temp.claim('h6again', 'bar');
select results_eq($$ select (pg_temp.coupon('h5', 'bar')).is_test, (pg_temp.coupon('h6again', 'bar')).is_test, (pg_temp.camp('bar')).issued_count $$,
                  $$ values (false, false, 2) $$, 'A01: rehearsal testers get a real coupon, also with a new account');
select tests.authenticate_as('admin');
select throws_ok($$ select public.admin_set_campaign_mode((pg_temp.camp('bar')).id, 'test') $$, 'P0001', 'live_data_exists', 'A02: no way back once real coupons exist');
select set_config('t.probe', (select token from public.staff_issue_probe_coupon((pg_temp.camp('bar')).id)), true);
select tests.authenticate_as('k1');
select is(pg_temp.scan(current_setting('t.probe')), 'redeemed', 'A03: a probe works at the event');
select is(pg_temp.scan((pg_temp.coupon('h5', 'bar')).token), 'redeemed', 'a real coupon at the event');
reset role;
select results_eq($$ select (pg_temp.camp('bar')).issued_count, (pg_temp.camp('bar')).redeemed_count $$, $$ values (2, 1) $$, 'A03: and never counts there');
select tests.authenticate_as('admin');
select public.admin_reset_campaign_test_data((pg_temp.camp('bar')).id);
reset role;
select results_eq($$ select (pg_temp.camp('bar')).issued_count, (pg_temp.camp('bar')).redeemed_count, count(*)::int from public.coupons where campaign_id = (pg_temp.camp('bar')).id $$,
                  $$ values (2, 1, 2) $$, 'A01: a reset at the event removes the probe only');

-- D. The NULL gotcha: a plain student gets a refusal from every staff and admin function; a guest cannot call one
select tests.authenticate_as('plain');
select throws_ok(format('select public.%s', f), '42501', 'forbidden', 'a student: ' || split_part(f, '(', 1))
from unnest(array['staff_set_campaign_switches(''%1$s'', true)', 'staff_issue_probe_coupon(''%1$s'')', 'staff_find_coupons(''%1$s'', ''абв'')',
                  'staff_export_campaign(''%1$s'')', 'admin_set_campaign_mode(''%1$s'', ''test'')', 'admin_reset_campaign_test_data(''%1$s'')']) with ordinality u (t, n),
     lateral (select format(t, (pg_temp.camp('bar')).id) as f) x order by n;
select throws_ok($$ select public.void_coupon((pg_temp.coupon('h6again', 'bar')).id, 'Просто так') $$, '42501', 'forbidden', 'a student: void_coupon');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.staff_find_coupons((pg_temp.camp('bar')).id, 'имя') $$, '42501', 'forbidden', 'a teacher runs no campaigns');
reset role;
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('redeem_coupon', 'void_coupon', 'issue_launch_coupon', 'campaign_live_stats', 'report_scan_latency', 'report_time_to_coupon',
               'staff_set_campaign_switches', 'staff_issue_probe_coupon', 'staff_find_coupons', 'staff_export_campaign',
               'admin_set_campaign_mode', 'admin_reset_campaign_test_data')), 0, 'a guest can call none of them');

-- E. Retention: a scan stays until 90 days after the campaign's own window
insert into public.coupon_scans (campaign_id, scanned_by, result, scanned_at)
select (pg_temp.camp(s)).id, tests.get_supabase_uid('k1'), 'invalid', now() - interval '100 days' from unnest(array['strict', 'lab']) s;
update public.campaigns set registration_starts_at = now() - interval '102 days', registration_ends_at = now() - interval '100 days',
  redeem_starts_at = now() - interval '102 days', redeem_ends_at = now() - interval '95 days' where slug = 'strict';
select tests.authenticate_as_service_role();
select public.run_retention();
reset role;
select results_eq($$ select pg_temp.scans('strict'), pg_temp.scans('lab') $$, $$ values (0, 1) $$, 'old scans go 90 days after the campaign, not before');


-- F. A sign-up holds a key-share lock on its campaign when it asks for the coupon. The lock that serialises the issuing must stand beside
--    it, or two sign-ups at the same moment wait for each other for ever (G2). The burst itself is in scripts/rls-smoke.ts.
select is_empty($$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                   where n.nspname in ('public', 'private') and p.prosrc ~* 'public\.campaigns where [^;]* for (update|share)' $$,
                'no function locks a campaign harder than «for no key update»');

select * from finish();
rollback;
