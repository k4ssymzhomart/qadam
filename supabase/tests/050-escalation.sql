-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(12);
select tests.authenticate_as('dana');
select throws_ok($$ update public.profiles set role = 'admin' where id = auth.uid() $$, '42501', null, 'no self-promotion');
select throws_ok($$ update public.profiles set committee_visible = true where id = auth.uid() $$, '42501', null,
                 'committee opt-in only through the RPC');
select throws_ok($$ update public.profile_private set guardian_consent_at = now() where user_id = auth.uid() $$, '42501', null,
                 'students cannot fake guardian consent');
select throws_ok($$ select public.set_committee_visibility(true) $$, 'P0001', 'guardian_consent_required',
                 'minors need recorded consent before committee opt-in');
select throws_ok($$ update public.profiles set display_name = 'Admin' where id = auth.uid() $$, '42501', 'display_name_is_derived',
                 'students cannot rename themselves freely');
select throws_ok($$ insert into public.coupons (campaign_id, user_id, token)
                    values ('60000000-0000-4000-a000-000000000001', auth.uid(), 'AAAAAAAAAAAAAAAAAAAAAA') $$, '42501', null,
                 'no direct coupon inserts');
-- Regression: NULL-propagating authorisation checks (see §6.1)
select throws_ok($$ select public.set_initiative_status('20000000-0000-4000-a000-000000000004', 'published') $$, '42501',
                 'approval_required', 'a student cannot self-publish her own proposal');
select throws_ok($$ select public.issue_award_certificate('10000000-0000-4000-a000-000000000016', 'Лучший волонтёр') $$, '42501', null,
                 'students cannot issue certificates');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 5::smallint, 'ok') $$, '42501', null,
                 'students cannot review works');
select tests.authenticate_as('teacher_pending');
select throws_ok($$ select public.set_initiative_status('20000000-0000-4000-a000-000000000005', 'published') $$, '42501', null,
                 'pending teacher has no staff powers');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.set_teacher_status('10000000-0000-4000-a000-000000000004', 'verified') $$, '42501', null,
                 'only a school admin verifies teachers');
select tests.authenticate_as('zavuch');
select results_eq($$ select public.set_teacher_status('10000000-0000-4000-a000-000000000004', 'verified')::text $$, array['verified'],
                  'school admin verifies a pending teacher');
select * from finish();
rollback;
