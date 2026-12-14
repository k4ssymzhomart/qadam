-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(9);
select set_config('t.aru_token', (select token from public.coupons where user_id = '10000000-0000-4000-a000-000000000005'), true);
select tests.authenticate_as('aru');
select results_eq($$ select token from public.issue_launch_coupon('launch') $$, array[current_setting('t.aru_token')],
                  'issuance is idempotent (L6: one coupon per account)');
select results_eq($$ select result::text from public.redeem_coupon(current_setting('t.aru_token')) $$, array['not_authorized'],
                  'holder without a grant cannot redeem');
select tests.authenticate_as('vol2');
select results_eq($$ select result::text || ':' || holder_first_name
                     from public.redeem_coupon('https://qadam.example/coupon/' || current_setting('t.aru_token')) $$,
                  array['redeemed:Аружан'], 'first scan redeems (URL form accepted) and shows the first name (L4)');
select results_eq($$ select result::text from public.redeem_coupon(current_setting('t.aru_token')) $$, array['already_used'],
                  'repeat scan or screenshot is red (L5)');
select results_eq($$ select result::text from public.redeem_coupon('AAAAAAAAAAAAAAAAAAAAAA') $$, array['invalid'], 'unknown token');
select results_eq($$ select count(*)::int from public.coupon_scans where scanned_by = auth.uid() $$, array[3], 'every attempt is logged');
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
