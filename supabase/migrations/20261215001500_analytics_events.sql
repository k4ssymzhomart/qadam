-- Δ1 (P1) · docs/03 §6.7 · first-party analytics [G3]; written only by server code with the secret key (docs/03 §18.8).
create table public.analytics_events (
  id bigint generated always as identity primary key,
  event text not null constraint analytics_events_event_ck check (event ~ '^[a-z_]+$'),
  actor_key text,                                   -- HMAC-SHA256(user id, ANALYTICS_SECRET); null for guests
  role public.app_role,
  school_id uuid references public.schools (id) on delete set null,
  props jsonb not null default '{}'::jsonb constraint analytics_events_props_ck check (jsonb_typeof(props) = 'object'),
  created_at timestamptz not null default now()
);
create index analytics_events_event_created_at_idx on public.analytics_events (event, created_at);
create index analytics_events_school_id_created_at_idx on public.analytics_events (school_id, created_at);
comment on table public.analytics_events is
  'G3 product analytics. No names, emails, free text, tokens or codes (docs/01 §12.1). Service role only.';

alter table public.analytics_events enable row level security;   -- no policies on purpose (lint 0008 expected)
revoke all on table public.analytics_events from public, anon, authenticated;
grant select, insert, delete on table public.analytics_events to service_role;
grant usage, select on sequence public.analytics_events_id_seq to service_role;

-- run_retention(): the 0014 body unchanged plus analytics events after 180 days (docs/03 R10)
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
  delete from public.analytics_events where created_at < now() - interval '180 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('analytics_events', n);
  return v;
end $$;
revoke execute on function public.run_retention() from public, anon, authenticated;
grant execute on function public.run_retention() to service_role;
