-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(9);
select set_config('t.cert', (select code from public.certificates where recipient_id = '10000000-0000-4000-a000-000000000005'
                             and kind = 'volunteer_hours'), true);
-- Team owner with a team work
select lives_ok($$ select public.prepare_account_deletion('10000000-0000-4000-a000-000000000006') $$, 'prepare: team owner');
select lives_ok($$ delete from auth.users where id = '10000000-0000-4000-a000-000000000006' $$, 'delete the auth user (FKs cascade)');
select results_eq($$ select owner_id is not null and owner_id <> '10000000-0000-4000-a000-000000000006'
                     from public.teams where id = '30000000-0000-4000-a000-000000000001' $$, array[true], 'team handed over to a member');
select results_eq($$ select w.author_id = t.owner_id from public.works w join public.teams t on t.id = w.team_id
                     where w.id = '50000000-0000-4000-a000-000000000006' $$, array[true], 'team work stays with the team');
-- Student with a coupon, certificates and a solo public work
-- Regression: certificate PDFs (they carry the name) must be returned for storage deletion even though prepare revokes them.
update public.certificates set pdf_path = 'certificates/regression.pdf' where code = current_setting('t.cert');
select results_eq($$ select (public.prepare_account_deletion('10000000-0000-4000-a000-000000000005') -> 'certificates') ? 'certificates/regression.pdf' $$,
                  array[true], 'prepare: student, and the revoked certificate PDF is listed for deletion');
select lives_ok($$ delete from auth.users where id = '10000000-0000-4000-a000-000000000005' $$, 'delete the student');
select results_eq($$ select count(*)::int from public.certificates where recipient_id is null and (status <> 'revoked' or recipient_name <> '—') $$,
                  array[0], 'orphaned certificates are revoked and scrubbed');
select results_eq($$ select revoked_reason || ':' || coalesce(holder, '∅') from public.verify_certificate(current_setting('t.cert')) $$,
                  array['owner_request:∅'], 'verify page says "revoked at the owner''s request", no name');
select results_eq($$ select count(*)::int from private.coupon_claim_keys k join public.campaigns c on c.id = k.campaign_id
                     where c.slug = 'launch' and k.coupon_id is null $$, array[1],
                  'dedupe key survives deletion (no coupon farming by delete + re-register)');
select * from finish();
rollback;
