-- Δ6 · P6 · launch module: test mode, backup codes, exactly-once redemption with the scanner's own repeat, campaign RPCs
-- docs/03 §6.7 Δ6 [L1–L6, ROLE5, D5]; docs/04 §5 holds the launch SQL. Dated after the newest file (P3 ruling), not 20261219000100.
-- Base bodies: issue_coupon, redeem_coupon, void_coupon and campaign_live_stats of 20261215001000, coordinated_campaign_ids of
-- 20261215000400, run_retention of 20261215001500. Gap fill G1 (PROGRESS.md › P6 › Decisions) stands in issue_coupon.

-- 1. Backup code: 40 random bits as 8 Crockford characters ------------------------------------------------
create or replace function private.gen_short_code()
returns text language plpgsql volatile set search_path = ''
as $$
declare
  v_alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   -- Crockford base32: no I, L, O, U
  v_bytes bytea := extensions.gen_random_bytes(5);                     -- 40 bits → 8 characters
  v_n bigint := 0;
  v_s text := '';
begin
  for i in 0..4 loop v_n := (v_n << 8) | get_byte(v_bytes, i); end loop;
  for i in 1..8 loop v_s := substr(v_alphabet, (v_n & 31)::int + 1, 1) || v_s; v_n := v_n >> 5; end loop;
  return v_s;
end $$;

-- 2. Enum, columns, backfill, constraints, indexes, blocked domains ---------------------------------------
create type public.campaign_mode as enum ('test', 'live');

alter table public.campaigns
  add column mode public.campaign_mode not null default 'test',
  add column live_since timestamptz,
  add column issuance_paused boolean not null default false,
  add column redeem_location jsonb not null default '{}'::jsonb check (jsonb_typeof(redeem_location) = 'object'),
  add column initiative_id uuid references public.initiatives (id) on delete set null;

alter table public.coupons
  add column short_code text,
  add column is_test boolean not null default false,
  add column time_to_coupon_ms integer check (time_to_coupon_ms between 1000 and 1800000),
  add column entry_source text check (entry_source in ('screen', 'poster', 'link', 'inapp'));
update public.coupons set short_code = private.gen_short_code() where short_code is null;   -- seed rows, if any
alter table public.coupons
  alter column short_code set not null,
  add constraint coupons_short_code_format check (short_code ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
  add constraint coupons_short_code_uq unique (short_code);

alter table public.coupon_scans
  add column reason text,
  add column input_kind text check (input_kind in ('token', 'short', 'unknown')),
  add column self_repeat boolean not null default false,
  add column is_test boolean not null default false,
  add column server_ms numeric(8,2),
  add column client_latency_ms integer check (client_latency_ms between 0 and 60000);

alter table private.coupon_claim_keys
  add column is_test boolean not null default false;   -- the reset removes test keys, also after account deletion

-- Backstop for exactly-once: a coupon can have at most one 'redeemed' scan row.
create unique index coupon_scans_one_redeemed on public.coupon_scans (coupon_id) where result = 'redeemed';
create index coupons_campaign_redeemer_idx on public.coupons (campaign_id, redeemed_by) where status = 'redeemed';

create table private.blocked_email_domains (domain text primary key);
alter table private.blocked_email_domains enable row level security;   -- no policies and no grants on purpose: functions only
insert into private.blocked_email_domains (domain) values
  ('mailinator.com'), ('yopmail.com'), ('10minutemail.com'), ('temp-mail.org'),
  ('guerrillamail.com'), ('sharklasers.com'), ('maildrop.cc'), ('dispostable.com'),
  ('getnada.com'), ('trashmail.com'), ('mail.tm'), ('emailondeck.com'),
  ('throwawaymail.com'), ('fakeinbox.com'), ('minuteinbox.com'), ('tempail.com'),
  ('dropmail.me'), ('mailnesia.com'), ('mohmal.com'), ('tempmail.dev');

-- 3. Who may scan: a live campaign-scope grant, or the admin for testing (R2) ------------------------------
create or replace function private.can_scan_campaign(p_campaign_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((select private.is_admin()), false)                           -- admin, for testing
      or exists (select 1 from public.coordinator_grants g                      -- a live campaign-scope grant
                  where g.user_id = (select auth.uid()) and g.scope = 'campaign' and g.campaign_id = p_campaign_id
                    and g.revoked_at is null and (g.expires_at is null or g.expires_at > now()));
$$;

create or replace function private.coordinated_campaign_ids()   -- tested name; school-scope grants and staff no longer count
returns setof uuid language sql stable security definer set search_path = ''
as $$ select c.id from public.campaigns c where private.can_scan_campaign(c.id) $$;

-- 4. Issuing ------------------------------------------------------------------------------------------------
create or replace function private.issue_coupon(p_user_id uuid, p_campaign_id uuid)
returns public.coupons language plpgsql security definer set search_path = ''
as $$
declare
  v_c public.campaigns;
  v_p public.profiles;
  v_coupon public.coupons;
  v_email text;
  v_confirmed boolean;
  v_tg bigint;
  v_keys text[];
  v_kinds text[];
  v_try int := 0;
begin
  -- Serialises stock and dedupe per campaign. Not «for update»: complete_onboarding holds a key-share lock on this row already
  -- (signup_campaign_id), so two sign-ups at the same moment would wait for each other for ever (G2).
  select * into v_c from public.campaigns where id = p_campaign_id for no key update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  select * into v_coupon from public.coupons where campaign_id = p_campaign_id and user_id = p_user_id;
  if found then return v_coupon; end if;                                         -- idempotent

  if v_c.status <> 'live' or v_c.issuance_paused                                  -- P6: issuance_paused
     or (v_c.registration_starts_at is not null and now() < v_c.registration_starts_at)
     or (v_c.registration_ends_at is not null and now() >= v_c.registration_ends_at) then
    raise exception 'campaign_closed' using errcode = 'P0001';
  end if;
  select * into v_p from public.profiles where id = p_user_id;
  if not found or v_p.onboarded_at is null or not (v_p.role = any (v_c.eligible_roles))
     or v_p.school_id is distinct from v_c.school_id                              -- P6: the campaign's school only
     or (v_p.school_verified_at is null and exists (select 1 from public.profile_private pp        -- G1: the school said «не наш ученик»
          where pp.user_id = p_user_id and pp.membership_declined_at is not null)) then
    raise exception 'not_eligible' using errcode = 'P0001';
  end if;
  select u.email,
         (u.email_confirmed_at is not null
          or exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google'
                     and i.identity_data ->> 'email_verified' = 'true'))
    into v_email, v_confirmed
    from auth.users u where u.id = p_user_id;
  if not coalesce(v_confirmed, false) then raise exception 'account_not_confirmed' using errcode = 'P0001'; end if;
  if exists (select 1 from private.blocked_email_domains d                         -- P6
              where d.domain = split_part(private.canonical_email(v_email), '@', 2)) then
    raise exception 'email_domain_blocked' using errcode = 'P0001';
  end if;
  select tl.telegram_user_id into v_tg from public.telegram_links tl where tl.user_id = p_user_id;
  if v_c.require_telegram and v_tg is null then raise exception 'telegram_required' using errcode = 'P0001'; end if;
  if v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then
    raise exception 'out_of_stock' using errcode = 'P0001';
  end if;

  -- Claim keys (L6): every e-mail on the account (all identities, canonical) + the linked Telegram id.
  select coalesce(array_agg(k.key_hash), '{}'), coalesce(array_agg(k.kind), '{}') into v_keys, v_kinds
  from (
    select distinct 'email'::text as kind, private.sha256_hex('email:' || private.canonical_email(e.addr)) as key_hash
    from (select u.email as addr from auth.users u where u.id = p_user_id
          union select i.identity_data ->> 'email' from auth.identities i where i.user_id = p_user_id) e
    where private.canonical_email(e.addr) is not null
    union
    select 'telegram', private.sha256_hex('tg:' || v_tg::text) where v_tg is not null
  ) k;
  if exists (select 1 from private.coupon_claim_keys ck
              where ck.campaign_id = p_campaign_id and ck.key_hash = any (v_keys)) then
    raise exception 'duplicate_identity' using errcode = 'P0001';
  end if;

  loop                                                                            -- P6: backup code, retried on a collision
    begin
      insert into public.coupons (campaign_id, user_id, token, short_code, is_test)
      values (p_campaign_id, p_user_id, private.random_token(16), private.gen_short_code(), v_c.mode = 'test')
      returning * into v_coupon;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 3 then raise; end if;
    end;
  end loop;
  insert into private.coupon_claim_keys (campaign_id, key_hash, coupon_id, key_kind, is_test)
  select p_campaign_id, k.h, v_coupon.id, k.kind, v_coupon.is_test from unnest(v_keys, v_kinds) as k(h, kind)
  on conflict do nothing;
  update public.campaigns set issued_count = issued_count + 1 where id = p_campaign_id;  -- a claim always counts (§5.1)
  perform private.notify(p_user_id, 'coupon.issued',
    jsonb_build_object('campaign_id', p_campaign_id, 'title', v_c.title), '/me/coupon');
  perform private.audit('coupon.issue', 'coupons', v_coupon.id::text, v_c.school_id,
    jsonb_build_object('is_test', v_coupon.is_test), p_user_id);
  return v_coupon;
end $$;

-- 5. Redeeming: exactly once --------------------------------------------------------------------------------
drop function if exists public.redeem_coupon(text);
create function public.redeem_coupon(p_token text)
returns table (
  result public.scan_result, reason text,
  redeemed_at timestamptz, seconds_since_redeemed integer, redeemed_by_me boolean, redeemed_by_name text,
  holder_first_name text, holder_grade smallint,
  campaign_title text, campaign_id uuid, is_test boolean, scan_ref bigint)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid     uuid := (select auth.uid());
  v_t0      timestamptz := clock_timestamp();
  v_raw     text := left(btrim(coalesce(p_token, '')), 512);
  v_token   text;
  v_short   text;
  v_kind    text := 'unknown';
  v_coupon  public.coupons;
  v_c       public.campaigns;
  v_result  public.scan_result;
  v_reason  text;
  v_mine    boolean := false;
  v_secs    integer;
  v_first   text;
  v_grade   smallint;
  v_by      text;
  v_test    boolean;
  v_ref     bigint;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  perform private.check_rate_limit('redeem_coupon', 120, 60);                     -- tested limit

  -- 1. Parse: https://…/coupon/<token>, a bare 22-character token, or the 8-character backup code.
  v_token := substring(v_raw from '/coupon/([A-Za-z0-9_-]{22})(?:[/?#]|$)');
  if v_token is null and v_raw ~ '^[A-Za-z0-9_-]{22}$' then v_token := v_raw; end if;
  if v_token is not null then
    v_kind := 'token';
    select * into v_coupon from public.coupons c where c.token = v_token for update;     -- 2. row lock: scans queue here
  else
    v_short := translate(upper(regexp_replace(v_raw, '[[:space:]-]', '', 'g')), 'OIL', '011');
    if v_short ~ '^[0-9A-HJKMNP-TV-Z]{8}$' then
      v_kind := 'short';
      perform private.check_rate_limit('redeem_coupon_short', 30, 60);           -- slows guessing of typed codes
      select * into v_coupon from public.coupons c where c.short_code = v_short for update;
    end if;
  end if;

  -- 3. Decide.
  if v_coupon.id is null then
    v_result := 'invalid'; v_reason := 'unknown_code';
    select c.* into v_c from public.campaigns c                                  -- attribute to the caller's live grant
      join public.coordinator_grants g on g.campaign_id = c.id
     where g.user_id = v_uid and g.scope = 'campaign' and g.revoked_at is null
       and (g.expires_at is null or g.expires_at > now()) and c.status = 'live'
     order by g.expires_at desc nulls last
     limit 1;
  else
    select * into v_c from public.campaigns c where c.id = v_coupon.campaign_id;
    if not coalesce(private.can_scan_campaign(v_c.id), false) then
      v_result := 'not_authorized';
      v_reason := case when exists (select 1 from public.coordinator_grants g
                                     where g.user_id = v_uid and g.scope = 'campaign' and g.revoked_at is null
                                       and (g.expires_at is null or g.expires_at > now()))
                       then 'wrong_campaign' else 'no_grant' end;
    elsif v_coupon.user_id = v_uid then
      v_result := 'not_authorized'; v_reason := 'self_redeem';                   -- nobody redeems their own coupon
    elsif v_coupon.status = 'redeemed' then
      v_result := 'already_used';                                                -- L5
    elsif v_coupon.status = 'void' then
      v_result := 'invalid'; v_reason := 'void';
    elsif v_c.status <> 'live' then
      v_result := 'campaign_closed'; v_reason := 'stopped';
    elsif v_c.redeem_starts_at is not null and now() < v_c.redeem_starts_at then
      v_result := 'campaign_closed'; v_reason := 'not_started';
    elsif v_c.redeem_ends_at is not null and now() >= v_c.redeem_ends_at then
      v_result := 'campaign_closed'; v_reason := 'ended';
    else
      -- 4. THE redemption: L4 timestamp + volunteer ID, inside the row lock taken in step 2.
      update public.coupons set status = 'redeemed', redeemed_at = now(), redeemed_by = v_uid
       where id = v_coupon.id
      returning * into v_coupon;
      if v_coupon.is_test = (v_c.mode = 'test') then                             -- counting rule §5.1
        update public.campaigns set redeemed_count = redeemed_count + 1 where id = v_c.id;
      end if;
      v_result := 'redeemed';
    end if;
  end if;

  -- 5. Details. The holder appears only on green screens (redeemed, or my own repeat within 60 s).
  if v_result in ('redeemed', 'already_used') then
    v_secs := floor(extract(epoch from now() - v_coupon.redeemed_at))::int;
    v_mine := coalesce(v_coupon.redeemed_by = v_uid, false);   -- NULL after the redeeming coordinator's account is deleted; self_repeat is not null
    select p.display_name into v_by from public.profiles p where p.id = v_coupon.redeemed_by;
  end if;
  if v_result = 'redeemed' or (v_result = 'already_used' and v_mine and v_secs < 60) then
    select pp.first_name, p.grade into v_first, v_grade
      from public.profiles p left join public.profile_private pp on pp.user_id = p.id
     where p.id = v_coupon.user_id;
  end if;
  v_test := coalesce(v_coupon.is_test, v_c.mode = 'test', false);

  -- 6. Audit row, same transaction: PostgREST answers only after the commit.
  insert into public.coupon_scans (campaign_id, coupon_id, scanned_by, result, reason, input_kind,
                                   self_repeat, is_test, server_ms, token_prefix)
  values (v_c.id, v_coupon.id, v_uid, v_result, v_reason, v_kind,
          v_result = 'already_used' and v_mine and v_secs < 60, v_test,
          round((extract(epoch from clock_timestamp() - v_t0) * 1000)::numeric, 2),
          case when v_coupon.id is null then left(v_raw, 6) end)
  returning id into v_ref;

  return query select
    v_result, v_reason,
    case when v_result in ('redeemed', 'already_used') then v_coupon.redeemed_at end,
    v_secs, v_mine, v_by, v_first, v_grade,
    case when v_result <> 'not_authorized' then v_c.title end,
    case when v_result <> 'not_authorized' then v_c.id end,
    v_test, v_ref;
end $$;

revoke execute on function public.redeem_coupon(text) from public, anon;
grant execute on function public.redeem_coupon(text) to authenticated;

-- 6. Void and live numbers ----------------------------------------------------------------------------------
-- void_coupon (P6 body): reason required, counting rule, lock order coupon → campaign (docs/04 §5.7 item 6)
create or replace function public.void_coupon(p_coupon_id uuid, p_reason text default null, p_reinstate boolean default false)
returns public.coupon_status language plpgsql security definer set search_path = ''
as $$
declare v_coupon public.coupons; v_c public.campaigns; v_counted boolean;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  p_reinstate := coalesce(p_reinstate, false);
  select * into v_coupon from public.coupons where id = p_coupon_id for update;
  if not found then raise exception 'coupon_not_found' using errcode = 'P0002'; end if;
  select * into v_c from public.campaigns where id = v_coupon.campaign_id for no key update;
  if not (private.is_admin() or (not p_reinstate and private.is_school_admin_of(v_c.school_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_counted := v_coupon.is_test = (v_c.mode = 'test');
  if p_reinstate then
    if v_coupon.status <> 'void' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
    if v_counted and v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then
      raise exception 'out_of_stock' using errcode = 'P0001';
    end if;
    update public.coupons set status = 'active', voided_at = null, voided_by = null, void_reason = null where id = p_coupon_id;
    if v_counted then update public.campaigns set issued_count = issued_count + 1 where id = v_c.id; end if;
  else
    if v_coupon.status <> 'active' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
    if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
    update public.coupons set status = 'void', voided_at = now(), voided_by = (select auth.uid()),
      void_reason = left(btrim(p_reason), 300) where id = p_coupon_id;
    if v_counted then update public.campaigns set issued_count = issued_count - 1 where id = v_c.id; end if;
  end if;
  perform private.audit(case when p_reinstate then 'coupon.reinstate' else 'coupon.void' end, 'coupons', p_coupon_id::text,
    v_c.school_id, jsonb_build_object('reason', left(btrim(p_reason), 300), 'is_test', v_coupon.is_test));
  return case when p_reinstate then 'active'::public.coupon_status else 'void'::public.coupon_status end;
end $$;

-- campaign_live_stats (P6 body, same signature). Full payload: admin + the school's school_admin (the tested counters
-- branch, not a scan right). Scanners get only the docs/04 §12.2 subset. Everyone else: null.
create or replace function public.campaign_live_stats(p_campaign_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_c public.campaigns; v_full boolean; v_t boolean; v_out jsonb;
begin
  if v_uid is null then return null; end if;
  select * into v_c from public.campaigns c where c.id = p_campaign_id;
  if not found then return null; end if;
  v_full := private.is_admin() or private.is_school_admin_of(v_c.school_id);
  if not (v_full or coalesce(private.can_scan_campaign(v_c.id), false)) then return null; end if;
  v_t := v_c.mode = 'test';                                    -- the is_test value that counts (§5.1)
  v_out := jsonb_build_object(
    'issued', v_c.issued_count, 'redeemed', v_c.redeemed_count, 'server_time', now(),
    'my_redeemed', (select count(*) from public.coupon_scans s where s.campaign_id = v_c.id and s.scanned_by = v_uid
                    and s.result = 'redeemed' and s.is_test = v_t),
    'blocked_repeats', (select count(*) from public.coupon_scans s where s.campaign_id = v_c.id
                        and s.result = 'already_used' and not s.self_repeat and s.is_test = v_t),
    'per_coordinator', (select coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'redeemed', x.n)
                          || case when v_full then jsonb_build_object('user_id', x.scanned_by, 'last_scan_at', x.last_at)
                                  else '{}'::jsonb end order by x.n desc), '[]'::jsonb)
                        from (select s.scanned_by, count(*) filter (where s.result = 'redeemed') as n, max(s.scanned_at) as last_at
                              from public.coupon_scans s
                              where s.campaign_id = v_c.id and s.is_test = v_t and s.scanned_by is not null
                              group by s.scanned_by) x
                        join public.profiles p on p.id = x.scanned_by));
  if not v_full then return v_out; end if;
  return v_out || jsonb_build_object(
    'status', v_c.status, 'mode', v_c.mode, 'max', v_c.max_coupons,
    'issuance_paused', v_c.issuance_paused,                    -- before the start `state` does not say so
    'coordinators', (select count(*) from public.coordinator_grants g
                     where g.campaign_id = v_c.id and g.revoked_at is null and g.expires_at > now()),
    'state', case when v_c.status = 'draft' then 'not_found' when v_c.status = 'closed' then 'stopped'
                  when v_c.registration_starts_at is not null and now() < v_c.registration_starts_at then 'not_started'
                  when v_c.registration_ends_at is not null and now() >= v_c.registration_ends_at then 'issuing_ended'
                  when v_c.issuance_paused then 'paused'
                  when v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then 'out_of_stock'
                  else 'open' end,
    'remaining', case when v_c.max_coupons is not null then greatest(v_c.max_coupons - v_c.issued_count, 0) end,
    'active', (select count(*) from public.coupons x where x.campaign_id = v_c.id and x.status = 'active' and x.is_test = v_t),
    'new_accounts', (select count(*) from public.profile_private pp join auth.users u on u.id = pp.user_id
                     where pp.signup_campaign_id = v_c.id
                       and (v_t or u.created_at >= coalesce(v_c.live_since, '-infinity'::timestamptz))),
    'scans_5m', (select count(*) from public.coupon_scans s where s.campaign_id = v_c.id and s.is_test = v_t
                 and s.scanned_at > now() - interval '5 minutes'),
    'by_result_5m', (select coalesce(jsonb_object_agg(q.r, q.n), '{}'::jsonb) from (
                       select s.result::text as r, count(*) as n from public.coupon_scans s
                       where s.campaign_id = v_c.id and s.is_test = v_t and s.scanned_at > now() - interval '5 minutes'
                       group by s.result) q),
    'unknown_codes', (select count(*) from public.coupon_scans s where s.campaign_id = v_c.id and s.is_test = v_t
                      and s.result = 'invalid'),
    'scan_ms_p50', (select percentile_cont(0.5) within group (order by s.client_latency_ms) from public.coupon_scans s
                    where s.campaign_id = v_c.id and s.is_test = v_t and s.client_latency_ms is not null),
    'scan_ms_p95', (select percentile_cont(0.95) within group (order by s.client_latency_ms) from public.coupon_scans s
                    where s.campaign_id = v_c.id and s.is_test = v_t and s.client_latency_ms is not null),
    'time_to_coupon_ms_p50', (select percentile_cont(0.5) within group (order by x.time_to_coupon_ms) from public.coupons x
                              where x.campaign_id = v_c.id and x.is_test = v_t and x.time_to_coupon_ms is not null),
    'redeemed_last_5m', (select count(*) from public.coupons x where x.campaign_id = v_c.id and x.is_test = v_t
                         and x.status = 'redeemed' and x.redeemed_at > now() - interval '5 minutes'),
    'by_provider', (select coalesce(jsonb_object_agg(q.provider, q.n), '{}'::jsonb) from (
                      select coalesce((select i.provider from auth.identities i where i.user_id = x.user_id
                                       order by i.created_at limit 1), 'unknown') as provider, count(*) as n
                      from public.coupons x where x.campaign_id = v_c.id and x.is_test = v_t group by 1) q),
    'by_source', (select coalesce(jsonb_object_agg(q.src, q.n), '{}'::jsonb) from (
                    select coalesce(x.entry_source, 'unknown') as src, count(*) as n from public.coupons x
                    where x.campaign_id = v_c.id and x.is_test = v_t group by 1) q),
    'issued_per_minute', (select coalesce(jsonb_agg(jsonb_build_object('minute', q.m, 'n', q.n) order by q.m), '[]'::jsonb)
                          from (select date_trunc('minute', x.issued_at) as m, count(*) as n from public.coupons x
                                where x.campaign_id = v_c.id and x.is_test = v_t and x.issued_at > now() - interval '30 minutes'
                                group by 1) q));
end $$;

-- 7. New RPCs -----------------------------------------------------------------------------------------------
create or replace function public.email_domain_allowed(p_email text)
returns boolean language sql stable security definer set search_path = ''
as $$ select not exists (select 1 from private.blocked_email_domains d
                         where d.domain = split_part(private.canonical_email(p_email), '@', 2)) $$;

create or replace function public.report_scan_latency(p_scan_ref bigint, p_ms integer)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_ms is null or p_ms not between 0 and 60000 then raise exception 'invalid_input' using errcode = '22023'; end if;
  update public.coupon_scans set client_latency_ms = p_ms
   where id = p_scan_ref and scanned_by = (select auth.uid()) and client_latency_ms is null;     -- own row, once
end $$;

create or replace function public.report_time_to_coupon(p_coupon_id uuid, p_ms integer, p_src text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_src is null or p_src not in ('screen', 'poster', 'link', 'inapp') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if p_ms is null or p_ms not between 1000 and 1800000 then return; end if;                     -- telemetry: ignore outliers
  update public.coupons set time_to_coupon_ms = p_ms, entry_source = p_src
   where id = p_coupon_id and user_id = (select auth.uid()) and time_to_coupon_ms is null;      -- owner, once
end $$;

create or replace function public.staff_set_campaign_switches(p_campaign_id uuid, p_issuance_paused boolean default null,
  p_status public.campaign_status default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_old public.campaigns; v_new public.campaigns;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_status is null and p_issuance_paused is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select * into v_old from public.campaigns where id = p_campaign_id for no key update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_old.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status is not null and p_status is distinct from v_old.status then
    if v_old.status = 'closed' and not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;  -- reopen
    update public.campaigns set status = p_status where id = p_campaign_id;      -- the transition trigger refuses the rest
  end if;
  if p_issuance_paused is not null and p_issuance_paused is distinct from v_old.issuance_paused then
    update public.campaigns set issuance_paused = p_issuance_paused where id = p_campaign_id;
  end if;
  select * into v_new from public.campaigns where id = p_campaign_id;
  perform private.audit('campaign.switch', 'campaigns', p_campaign_id::text, v_old.school_id,
    jsonb_build_object('old', jsonb_build_object('status', v_old.status, 'issuance_paused', v_old.issuance_paused),
                       'new', jsonb_build_object('status', v_new.status, 'issuance_paused', v_new.issuance_paused)));
  return jsonb_build_object('status', v_new.status, 'issuance_paused', v_new.issuance_paused);
end $$;

create or replace function public.staff_issue_probe_coupon(p_campaign_id uuid)
returns table (coupon_id uuid, token text, short_code text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v_uid uuid := (select auth.uid()); v_c public.campaigns; v_old public.coupons; v_new public.coupons; v_try int := 0;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_c from public.campaigns where id = p_campaign_id for no key update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.status <> 'live' then raise exception 'campaign_closed' using errcode = 'P0001'; end if;
  -- Staff never hold a regular coupon (eligible_roles = {student}): the caller's is_test coupon here is their probe.
  select * into v_old from public.coupons c where c.campaign_id = p_campaign_id and c.user_id = v_uid and c.is_test;
  if found then
    delete from public.coupon_scans s where s.coupon_id = v_old.id;
    delete from public.coupons c where c.id = v_old.id;
    if v_c.mode = 'test' then                                                    -- it counted (§5.1)
      update public.campaigns set
        issued_count = issued_count - case when v_old.status <> 'void' then 1 else 0 end,
        redeemed_count = redeemed_count - case when v_old.status = 'redeemed' then 1 else 0 end
      where id = p_campaign_id returning * into v_c;
    end if;
  end if;
  if v_c.mode = 'test' and v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then
    raise exception 'out_of_stock' using errcode = 'P0001';                      -- campaigns_stock_ck would refuse the count
  end if;
  loop
    begin
      insert into public.coupons (campaign_id, user_id, token, short_code, is_test)
      values (p_campaign_id, v_uid, private.random_token(16), private.gen_short_code(), true) returning * into v_new;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 3 then raise; end if;
    end;
  end loop;
  if v_c.mode = 'test' then update public.campaigns set issued_count = issued_count + 1 where id = p_campaign_id; end if;
  perform private.audit('coupon.probe', 'coupons', v_new.id::text, v_c.school_id, jsonb_build_object('mode', v_c.mode));
  return query select v_new.id, v_new.token, v_new.short_code;
end $$;

create or replace function public.admin_reset_campaign_test_data(p_campaign_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_c public.campaigns; v_keys int; v_scans int; v_coupons int;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_c from public.campaigns where id = p_campaign_id for no key update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  delete from private.coupon_claim_keys k
   where k.campaign_id = p_campaign_id and k.is_test;   -- test keys, also those whose coupon went with a deleted account (docs/04 §5.2)
  get diagnostics v_keys = row_count;
  delete from public.coupon_scans s where s.campaign_id = p_campaign_id and s.is_test;
  get diagnostics v_scans = row_count;
  delete from public.coupons c where c.campaign_id = p_campaign_id and c.is_test;
  get diagnostics v_coupons = row_count;
  update public.campaigns c set                                                -- recount (§5.1)
    issued_count = (select count(*) from public.coupons x
                     where x.campaign_id = c.id and x.status <> 'void' and x.is_test = (c.mode = 'test')),
    redeemed_count = (select count(*) from public.coupons x
                       where x.campaign_id = c.id and x.status = 'redeemed' and x.is_test = (c.mode = 'test'))
  where c.id = p_campaign_id;
  perform private.audit('campaign.reset_test', 'campaigns', p_campaign_id::text, v_c.school_id,
    jsonb_build_object('coupons', v_coupons, 'scans', v_scans, 'claim_keys', v_keys));
  return jsonb_build_object('coupons', v_coupons, 'scans', v_scans, 'claim_keys', v_keys);
end $$;

create or replace function public.admin_set_campaign_mode(p_campaign_id uuid, p_mode public.campaign_mode)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_c public.campaigns; v_reset jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_mode is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select * into v_c from public.campaigns where id = p_campaign_id for no key update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if v_c.mode = p_mode then return jsonb_build_object('mode', p_mode, 'changed', false); end if;   -- idempotent
  if p_mode = 'live' then
    v_reset := public.admin_reset_campaign_test_data(p_campaign_id);            -- same transaction
    update public.campaigns set mode = 'live', live_since = now() where id = p_campaign_id;
    perform private.audit('campaign.mode_live', 'campaigns', p_campaign_id::text, v_c.school_id, v_reset);
  else
    if exists (select 1 from public.coupons c where c.campaign_id = p_campaign_id and not c.is_test) then
      raise exception 'live_data_exists' using errcode = 'P0001';
    end if;
    update public.campaigns c set mode = 'test', live_since = null,
      issued_count = (select count(*) from public.coupons x where x.campaign_id = c.id and x.status <> 'void' and x.is_test),
      redeemed_count = (select count(*) from public.coupons x where x.campaign_id = c.id and x.status = 'redeemed' and x.is_test)
    where c.id = p_campaign_id;
    perform private.audit('campaign.switch', 'campaigns', p_campaign_id::text, v_c.school_id,
      jsonb_build_object('old', jsonb_build_object('mode', 'live'), 'new', jsonb_build_object('mode', 'test')));
  end if;
  return jsonb_build_object('mode', p_mode, 'changed', true) || v_reset;
end $$;

create or replace function public.staff_find_coupons(p_campaign_id uuid, p_query text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_c public.campaigns; v_q text := btrim(coalesce(p_query, '')); v_like text; v_short text; v_rows jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_c from public.campaigns where id = p_campaign_id;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(v_q) < 3 then raise exception 'invalid_input' using errcode = '22023'; end if;
  v_like := private.escape_like(lower(left(v_q, 60))) || '%';
  v_short := translate(upper(regexp_replace(v_q, '[[:space:]-]', '', 'g')), 'OIL', '011');
  select coalesce(jsonb_agg(to_jsonb(r) order by r.issued_at desc), '[]'::jsonb) into v_rows from (
    select k.id as coupon_id, pp.first_name, upper(left(pp.last_name, 1)) as last_initial, p.grade, k.short_code,
           k.status, k.is_test, k.issued_at, k.redeemed_at, rp.display_name as redeemed_by_name
    from public.coupons k
    join public.profiles p on p.id = k.user_id
    left join public.profile_private pp on pp.user_id = k.user_id
    left join public.profiles rp on rp.id = k.redeemed_by
    where k.campaign_id = p_campaign_id
      and (lower(pp.first_name) like v_like or lower(pp.last_name) like v_like
           or lower(pp.first_name || ' ' || coalesce(pp.last_name, '')) like v_like
           or (v_short ~ '^[0-9A-HJKMNP-TV-Z]{3,8}$' and k.short_code like v_short || '%')
           or exists (select 1 from auth.users u where u.id = k.user_id and lower(u.email) like v_like))
    order by k.issued_at desc limit 20) r;                                     -- never tokens, never emails
  perform private.audit('coupon.find', 'campaigns', p_campaign_id::text, v_c.school_id, '{}'::jsonb);   -- never the query
  return v_rows;
end $$;

create or replace function public.staff_export_campaign(p_campaign_id uuid)
returns table (short_code text, status public.coupon_status, is_test boolean, issued_at timestamptz, redeemed_at timestamptz,
               coordinator text, holder_grade smallint, entry_source text, time_to_coupon_ms integer)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v_c public.campaigns;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_c from public.campaigns c where c.id = p_campaign_id;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.audit('campaign.export', 'campaigns', p_campaign_id::text, v_c.school_id, '{}'::jsonb);
  return query
    select k.short_code, k.status, k.is_test, k.issued_at, k.redeemed_at, rp.display_name, p.grade, k.entry_source,
           k.time_to_coupon_ms
    from public.coupons k join public.profiles p on p.id = k.user_id left join public.profiles rp on rp.id = k.redeemed_by
    where k.campaign_id = p_campaign_id order by k.issued_at;
end $$;

-- 8. Policies, column grants, audit trail of the settings ---------------------------------------------------
-- Δ6 item 8: configure = admin only (R3). campaigns_select stays as tested.
drop policy campaigns_insert on public.campaigns;
drop policy campaigns_update on public.campaigns;
create policy campaigns_insert on public.campaigns for insert to authenticated with check ((select private.is_admin()));
create policy campaigns_update on public.campaigns for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Δ6 item 10: column-level reads (never description, created_by) + the two new writable columns.
revoke select on public.campaigns from anon, authenticated;
grant select (id, slug, school_id, title, prize_label, status, registration_starts_at, registration_ends_at,
              redeem_starts_at, redeem_ends_at, max_coupons, issued_count, redeem_location, issuance_paused, mode)
  on public.campaigns to anon;
grant select (id, slug, school_id, title, prize_label, status, registration_starts_at, registration_ends_at,
              redeem_starts_at, redeem_ends_at, max_coupons, issued_count, redeem_location, issuance_paused, mode,
              redeemed_count, eligible_roles, require_telegram, initiative_id, live_since, created_at, updated_at)
  on public.campaigns to authenticated;
grant insert (redeem_location, initiative_id), update (redeem_location, initiative_id) on public.campaigns to authenticated;

-- Δ6 item 8: audit settings edits (switches and mode changes are audited by their RPCs).
create or replace function private.campaigns_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_cols text[];
begin
  if tg_op = 'INSERT' then
    perform private.audit('campaign.create', 'campaigns', new.id::text, new.school_id,
      jsonb_build_object('slug', new.slug, 'status', new.status, 'mode', new.mode));
  else
    select coalesce(array_agg(n.key order by n.key), '{}') into v_cols
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o on o.key = n.key
    where n.value is distinct from o.value
      and n.key not in ('updated_at', 'issued_count', 'redeemed_count', 'status', 'issuance_paused', 'mode', 'live_since');
    if cardinality(v_cols) > 0 then
      perform private.audit('campaign.update', 'campaigns', new.id::text, new.school_id, jsonb_build_object('columns', v_cols));
    end if;
  end if;
  return null;
end $$;
create trigger campaigns_audit
  after insert or update of title, description, prize_label, redeem_location, registration_starts_at, registration_ends_at,
    redeem_starts_at, redeem_ends_at, max_coupons, eligible_roles, require_telegram, initiative_id
  on public.campaigns for each row execute function private.campaigns_audit();

-- 9. Retention: scans live until 90 days after the campaign's redeem window ---------------------------------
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
  delete from public.coupon_scans s
   where s.scanned_at < now() - interval '90 days'
     and coalesce((select c.redeem_ends_at from public.campaigns c where c.id = s.campaign_id), s.scanned_at)
         < now() - interval '90 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('coupon_scans', n);
  delete from public.activity_days where day < (now() at time zone 'Asia/Almaty')::date - 400;
  get diagnostics n = row_count; v := v || jsonb_build_object('activity_days', n);
  delete from public.audit_log where created_at < now() - interval '365 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('audit_log', n);
  delete from public.analytics_events where created_at < now() - interval '180 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('analytics_events', n);
  return v;
end $$;

-- 10. EXECUTE ------------------------------------------------------------------------------------------------
-- docs/03 §7.5, §7.7. Recreated redeem_coupon is re-granted here too.
revoke execute on function
  public.email_domain_allowed(text), public.report_scan_latency(bigint, integer), public.report_time_to_coupon(uuid, integer, text),
  public.staff_set_campaign_switches(uuid, boolean, public.campaign_status), public.staff_issue_probe_coupon(uuid),
  public.staff_find_coupons(uuid, text), public.staff_export_campaign(uuid),
  public.admin_set_campaign_mode(uuid, public.campaign_mode), public.admin_reset_campaign_test_data(uuid),
  public.redeem_coupon(text)
from public, anon;
grant execute on function public.email_domain_allowed(text) to anon, authenticated;     -- guest allowlist: 10 (test 001)
grant execute on function
  public.report_scan_latency(bigint, integer), public.report_time_to_coupon(uuid, integer, text),
  public.staff_set_campaign_switches(uuid, boolean, public.campaign_status), public.staff_issue_probe_coupon(uuid),
  public.staff_find_coupons(uuid, text), public.staff_export_campaign(uuid),
  public.admin_set_campaign_mode(uuid, public.campaign_mode), public.admin_reset_campaign_test_data(uuid),
  public.redeem_coupon(text)
to authenticated;
grant execute on function private.can_scan_campaign(uuid) to anon, authenticated;        -- policy-helper convention (0013 §2)
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
