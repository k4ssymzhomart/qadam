-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- L1/L2 through the auth trigger: e-mail sign-up from /go/launch, coupon appears only after confirmation.
begin;
select plan(4);
insert into auth.users (id, email, raw_user_meta_data) values ('70000000-0000-4000-a000-000000000001', 'madina.li@example.test',
  '{"test_identifier": "launch1", "first_name": "Мадина", "last_name": "Ли", "grade": "9", "campaign": "launch", "accept_terms": "true"}');
select results_eq($$ select onboarded_at is not null and school_verified_via = 'campaign' and display_name = 'Мадина Л.'
                     from public.profiles where id = '70000000-0000-4000-a000-000000000001' $$, array[true],
                  'simplified form onboards the student via the campaign');
select results_eq($$ select count(*)::int from public.coupons where user_id = '70000000-0000-4000-a000-000000000001' $$, array[0],
                  'no coupon before the account is confirmed (L2)');
update auth.users set email_confirmed_at = now() where id = '70000000-0000-4000-a000-000000000001';
select results_eq($$ select count(*)::int from public.coupons where user_id = '70000000-0000-4000-a000-000000000001' and status = 'active' $$,
                  array[1], 'coupon issued automatically on confirmation');
select results_eq($$ select count(*)::int from public.notifications
                     where user_id = '70000000-0000-4000-a000-000000000001' and kind = 'coupon.issued' $$, array[1],
                  'holder is notified (in-app; Telegram fan-out if linked)');
select * from finish();
rollback;
