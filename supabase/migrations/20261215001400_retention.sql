-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 14/14 · retention (periods are proposals; the school confirms them, §10.10)
create or replace function public.run_retention()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v jsonb := '{}'::jsonb; n int;
begin
  delete from public.notifications
  where (read_at is not null and created_at < now() - interval '90 days') or created_at < now() - interval '180 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('notifications', n);
  delete from public.telegram_link_tokens where expires_at < now() - interval '1 day';
  get diagnostics n = row_count; v := v || jsonb_build_object('telegram_link_tokens', n);
  delete from private.rate_limits where window_start < now() - interval '2 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('rate_limits', n);
  delete from private.coupon_claim_keys k using public.campaigns c
  where c.id = k.campaign_id and c.status = 'closed' and coalesce(c.redeem_ends_at, c.updated_at) < now() - interval '30 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('coupon_claim_keys', n);
  delete from public.coupon_scans where scanned_at < now() - interval '180 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('coupon_scans', n);
  delete from public.activity_days where day < (now() at time zone 'Asia/Almaty')::date - 400;
  get diagnostics n = row_count; v := v || jsonb_build_object('activity_days', n);
  delete from public.audit_log where created_at < now() - interval '365 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('audit_log', n);
  return v;
end $$;
revoke execute on function public.run_retention() from public, anon, authenticated;
grant execute on function public.run_retention() to service_role;

-- pg_cron on the Free plan is UNVERIFIED. If this line fails, delete it and call run_retention() daily
-- from a Vercel cron route using the secret key.
create extension if not exists pg_cron;
select cron.schedule('qadam-retention', '15 21 * * *', $$select public.run_retention()$$);   -- 02:15 Asia/Almaty (UTC+5)
