-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(15);
select set_config('t.aru_token', (select token from public.coupons where user_id = '10000000-0000-4000-a000-000000000005'), true);
select tests.authenticate_as('aru');
select results_eq($$ select token from public.issue_launch_coupon('launch') $$, array[current_setting('t.aru_token')],
                  'issuance is idempotent (L6: one coupon per account)');
select results_eq($$ select result::text from public.redeem_coupon(current_setting('t.aru_token')) $$, array['not_authorized'],
                  'holder without a grant cannot redeem');
select tests.authenticate_as('vol2');
select results_eq($$ select result::text || ':' || holder_first_name, holder_grade, redeemed_by_me
                     from public.redeem_coupon('https://qadam.example/coupon/' || current_setting('t.aru_token')) $$,
                  $$ values ('redeemed:Аружан', 9::smallint, true) $$, 'first scan redeems (URL form accepted) and shows the first name and grade (L4)');
select results_eq($$ select result::text, redeemed_by_me, seconds_since_redeemed < 60 from public.redeem_coupon(current_setting('t.aru_token')) $$,
                  $$ values ('already_used', true, true) $$, 'my own repeat is known as mine (a lost answer is never a false red)');
select results_eq($$ select result::text from public.redeem_coupon('AAAAAAAAAAAAAAAAAAAAAA') $$, array['invalid'], 'unknown token');
select results_eq($$ select count(*)::int from public.coupon_scans where scanned_by = auth.uid() $$, array[3], 'every attempt is logged');
select tests.authenticate_as('vol3');
select results_eq($$ select result::text, redeemed_by_me, holder_first_name, redeemed_by_name from public.redeem_coupon(current_setting('t.aru_token')) $$,
                  $$ select 'already_used', false, null::text, display_name from public.profiles where id = tests.get_supabase_uid('vol2') $$,
                  'a repeat scan or a screenshot at another lane is red, with the volunteer and without the holder (L5)');
-- A school-wide grant scans no coupons (R2)
select tests.authenticate_as('s3');
select set_config('t.s3_token', (select token from public.issue_launch_coupon('launch')), true);
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.grant_coordinator(tests.get_supabase_uid('s2'), 'school', '00000000-0000-4000-a000-000000000001') $$,
                'the school admin grants a school-wide scope');
select tests.authenticate_as('s2');
select results_eq($$ select result::text, reason from public.redeem_coupon(current_setting('t.s3_token')) $$,
                  $$ values ('not_authorized', 'no_grant') $$, 'a school-wide grant does not redeem coupons');
select tests.authenticate_as('s3');
select results_eq($$ select status::text from public.coupons where token = current_setting('t.s3_token') $$, array['active'], 'the coupon stays active');
-- Column grants of campaigns
select tests.clear_authentication();
select throws_ok($$ select description from public.campaigns $$, '42501', null, 'a guest does not read the notes of a campaign');
select results_eq($$ select count(*)::int from (select id, slug, school_id, title, prize_label, status, registration_starts_at, registration_ends_at,
                       redeem_starts_at, redeem_ends_at, max_coupons, issued_count, redeem_location, issuance_paused, mode
                     from public.campaigns where slug = 'launch') c $$, array[1], 'a guest reads what the landing page needs');
select tests.authenticate_as_service_role();
select tests.create_supabase_user('dup1', 'zhan.ar+launch@gmail.com');
select tests.create_supabase_user('dup2', 'zhanar@googlemail.com');
reset role;  -- tests.create_supabase_user never confirms; confirm as GoTrue would
update auth.users set email_confirmed_at = now() where raw_user_meta_data ->> 'test_identifier' in ('dup1', 'dup2');
select tests.authenticate_as('dup1');
select lives_ok($$ select public.complete_onboarding('student', 'Жанар', 'Ким', p_grade => 8::smallint, p_campaign_slug => 'launch',
                                                    p_accept_terms => true) $$, 'launch onboarding through the campaign');
select results_eq($$ select count(*)::int from public.coupons where user_id = auth.uid() $$, array[1],
                  'coupon issued automatically for a confirmed account (L2)');
select tests.authenticate_as('dup2');
select public.complete_onboarding('student', 'Жанар', 'Ким', p_grade => 8::smallint, p_campaign_slug => 'launch', p_accept_terms => true);
select throws_ok($$ select * from public.issue_launch_coupon('launch') $$, 'P0001', 'duplicate_identity',
                 'same canonical Gmail on another account -> no second coupon (L6)');
select * from finish();
rollback;
