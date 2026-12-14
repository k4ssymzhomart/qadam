-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 10/14 · F4.1–F4.3, L1–L6

-- Internal: one certificate row (idempotent per signup / defence / hackathon). PDFs are rendered on demand by
-- /api/certificates/[code]/pdf from this row and its snapshot (pdf-lib + seals), then optionally cached in Storage.
create or replace function private.issue_certificate(
  p_kind public.certificate_kind, p_recipient uuid, p_school uuid, p_title text, p_issued_by uuid,
  p_initiative uuid default null, p_signup uuid default null, p_work uuid default null, p_review uuid default null,
  p_hackathon uuid default null, p_hours numeric default null, p_grade smallint default null, p_extra_partners uuid[] default '{}')
returns public.certificates language plpgsql security definer set search_path = ''
as $$
declare
  v_cert public.certificates;
  v_name text;
  v_short text;
  v_partners uuid[];
  v_snapshot jsonb;
begin
  select * into v_cert from public.certificates c
  where (p_signup is not null and c.signup_id = p_signup)
     or (p_kind = 'project_defense' and p_work is not null and c.work_id = p_work and c.recipient_id = p_recipient and c.kind = 'project_defense')
     or (p_hackathon is not null and c.hackathon_id = p_hackathon and c.recipient_id = p_recipient and c.kind = p_kind)
  limit 1;
  if found then return v_cert; end if;

  select coalesce(pp.full_name, p.display_name), p.display_name into v_name, v_short
  from public.profiles p left join public.profile_private pp on pp.user_id = p.id where p.id = p_recipient;
  if v_name is null then raise exception 'recipient_not_found' using errcode = 'P0002'; end if;

  select coalesce(array_agg(sp.partner_id order by sp.sort_order), '{}') into v_partners
  from public.school_partners sp join public.partners pa on pa.id = sp.partner_id
  where sp.school_id = p_school and sp.on_certificates and pa.is_active;
  v_partners := v_partners || coalesce((select array_agg(x) from unnest(coalesce(p_extra_partners, '{}'::uuid[])) x
                                        where not (x = any (v_partners))
                                          and exists (select 1 from public.partners pa where pa.id = x and pa.is_active)), '{}');

  select jsonb_build_object(
    'recipient_short', v_short,                                     -- «Аружан С.» for the public verify page
    'school', (select jsonb_build_object('ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en) from public.schools s where s.id = p_school),
    'partners', coalesce((select jsonb_agg(jsonb_build_object('slug', pa.slug, 'name_ru', pa.name_ru, 'name_kk', pa.name_kk,
                   'name_en', pa.name_en, 'seal_path', pa.seal_path, 'logo_path', pa.logo_path) order by array_position(v_partners, pa.id))
                 from public.partners pa where pa.id = any (v_partners)), '[]'::jsonb),
    'signatory', (select jsonb_build_object('name', coalesce(pp.full_name, p.display_name), 'title', p.staff_title)
                  from public.profiles p left join public.profile_private pp on pp.user_id = p.id where p.id = p_issued_by))
  into v_snapshot;

  for i in 1..5 loop
    begin
      insert into public.certificates (code, kind, recipient_id, school_id, issued_by, initiative_id, signup_id, work_id, review_id,
                                       hackathon_id, title, recipient_name, hours, grade, partner_ids, snapshot)
      values ('QDM-' || private.random_base32(4) || '-' || private.random_base32(4), p_kind, p_recipient, p_school, p_issued_by,
              p_initiative, p_signup, p_work, p_review, p_hackathon, left(p_title, 200), left(v_name, 120), p_hours, p_grade,
              v_partners, v_snapshot)
      returning * into v_cert;
      exit;
    exception when unique_violation then
      if i = 5 then raise; end if;          -- 40-bit code collision: retry with a new code
    end;
  end loop;
  perform private.notify(p_recipient, 'certificate.issued', jsonb_build_object('code', v_cert.code, 'title', v_cert.title, 'kind', p_kind),
    '/me/certificates');
  return v_cert;
end $$;

create or replace function public.issue_award_certificate(p_user_id uuid, p_title text,
  p_kind public.certificate_kind default 'award', p_hackathon_id uuid default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_school uuid; v_cert public.certificates;
begin
  if p_kind not in ('award', 'hackathon') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  select p.school_id into v_school from public.profiles p where p.id = p_user_id and p.role = 'student';
  if v_school is null then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not (private.is_admin() or private.is_staff_of(v_school)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_title)), 0) < 3 then raise exception 'title_required' using errcode = '22023'; end if;
  v_cert := private.issue_certificate(p_kind, p_user_id, v_school, btrim(p_title), (select auth.uid()), p_hackathon => p_hackathon_id,
    p_extra_partners => coalesce((select array[h.partner_id] from public.hackathons h where h.id = p_hackathon_id and h.partner_id is not null), '{}'));
  perform private.audit('certificate.award', 'certificates', v_cert.id::text, v_school, jsonb_build_object('kind', p_kind, 'title', p_title));
  return v_cert.code;
end $$;

create or replace function public.revoke_certificate(p_code text, p_reason text default null, p_reinstate boolean default false)
returns public.certificate_status language plpgsql security definer set search_path = ''
as $$
declare v_c public.certificates; v_uid uuid := (select auth.uid());
begin
  p_reinstate := coalesce(p_reinstate, false);
  select * into v_c from public.certificates where code = private.normalize_certificate_code(p_code) for update;
  if not found then raise exception 'certificate_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)
          or (not p_reinstate and coalesce(v_c.issued_by = v_uid, false) and private.is_staff_of(v_c.school_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_reinstate then
    if v_c.recipient_id is null then raise exception 'recipient_deleted' using errcode = 'P0001'; end if;
    update public.certificates set status = 'issued', revoked_at = null, revoked_by = null, revoke_reason = null where id = v_c.id;
  else
    if coalesce(char_length(btrim(p_reason)), 0) = 0 then raise exception 'reason_required' using errcode = 'P0001'; end if;
    update public.certificates set status = 'revoked', revoked_at = now(), revoked_by = v_uid,
      revoke_reason = left(btrim(p_reason), 500), pdf_path = null   -- server deletes the cached PDF
    where id = v_c.id;
    perform private.notify(v_c.recipient_id, 'certificate.revoked', jsonb_build_object('code', v_c.code, 'title', v_c.title), '/me/certificates');
  end if;
  perform private.audit(case when p_reinstate then 'certificate.reinstate' else 'certificate.revoke' end, 'certificates', v_c.id::text,
    v_c.school_id, jsonb_build_object('code', v_c.code, 'reason', left(p_reason, 500)));
  return case when p_reinstate then 'issued'::public.certificate_status else 'revoked'::public.certificate_status end;
end $$;

-- F4.3: anyone can verify a code. No internal ids, holder shown as «Аружан С.», no name once revoked.
create or replace function public.verify_certificate(p_code text)
returns table (code text, status public.certificate_status, kind public.certificate_kind, title text, holder text,
               school jsonb, partners jsonb, signatory jsonb, issued_at timestamptz, hours numeric,
               revoked_at timestamptz, revoked_reason text)
language sql stable security definer set search_path = ''
as $$
  select c.code, c.status, c.kind, c.title,
         case when c.status = 'issued' then c.snapshot ->> 'recipient_short' end,
         c.snapshot -> 'school', c.snapshot -> 'partners', c.snapshot -> 'signatory', c.issued_at, c.hours, c.revoked_at,
         case when c.status = 'revoked' then case when c.revoke_reason = 'owner_request' then 'owner_request' else 'revoked' end end
  from public.certificates c
  where c.code = private.normalize_certificate_code(p_code)
$$;

-- L2 + L6: one coupon per account per campaign, only for confirmed accounts, deduped across identities.
create or replace function private.issue_coupon(p_user_id uuid, p_campaign_id uuid)
returns public.coupons language plpgsql security definer set search_path = ''
as $$
declare
  v_c public.campaigns;
  v_p public.profiles;
  v_coupon public.coupons;
  v_confirmed boolean;
  v_tg bigint;
  v_keys text[];
  v_kinds text[];
begin
  select * into v_c from public.campaigns where id = p_campaign_id for update;   -- serialises stock + dedupe per campaign
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  select * into v_coupon from public.coupons where campaign_id = p_campaign_id and user_id = p_user_id;
  if found then return v_coupon; end if;                                         -- idempotent

  if v_c.status <> 'live' or (v_c.registration_starts_at is not null and now() < v_c.registration_starts_at)
     or (v_c.registration_ends_at is not null and now() >= v_c.registration_ends_at) then
    raise exception 'campaign_closed' using errcode = 'P0001';
  end if;
  select * into v_p from public.profiles where id = p_user_id;
  if not found or v_p.onboarded_at is null or not (v_p.role = any (v_c.eligible_roles)) then
    raise exception 'not_eligible' using errcode = 'P0001';
  end if;
  select (u.email_confirmed_at is not null
          or exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google'
                     and i.identity_data ->> 'email_verified' = 'true'))
    into v_confirmed from auth.users u where u.id = p_user_id;
  if not coalesce(v_confirmed, false) then raise exception 'account_not_confirmed' using errcode = 'P0001'; end if;
  select tl.telegram_user_id into v_tg from public.telegram_links tl where tl.user_id = p_user_id;
  if v_c.require_telegram and v_tg is null then raise exception 'telegram_required' using errcode = 'P0001'; end if;
  if v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then raise exception 'out_of_stock' using errcode = 'P0001'; end if;

  -- Claim keys: every e-mail on the account (all identities, canonicalised) + the linked Telegram account.
  select coalesce(array_agg(k.key_hash), '{}'), coalesce(array_agg(k.kind), '{}') into v_keys, v_kinds
  from (
    select distinct 'email'::text as kind, private.sha256_hex('email:' || private.canonical_email(e.addr)) as key_hash
    from (select u.email as addr from auth.users u where u.id = p_user_id
          union select i.identity_data ->> 'email' from auth.identities i where i.user_id = p_user_id) e
    where private.canonical_email(e.addr) is not null
    union
    select 'telegram', private.sha256_hex('tg:' || v_tg::text) where v_tg is not null
  ) k;
  if exists (select 1 from private.coupon_claim_keys ck where ck.campaign_id = p_campaign_id and ck.key_hash = any (v_keys)) then
    raise exception 'duplicate_identity' using errcode = 'P0001';
  end if;

  insert into public.coupons (campaign_id, user_id, token) values (p_campaign_id, p_user_id, private.random_token(16))
  returning * into v_coupon;
  insert into private.coupon_claim_keys (campaign_id, key_hash, coupon_id, key_kind)
  select p_campaign_id, k.h, v_coupon.id, k.kind from unnest(v_keys, v_kinds) as k(h, kind)
  on conflict do nothing;
  update public.campaigns set issued_count = issued_count + 1 where id = p_campaign_id;
  perform private.notify(p_user_id, 'coupon.issued', jsonb_build_object('campaign_id', p_campaign_id, 'title', v_c.title), '/me/coupon');
  perform private.audit('coupon.issue', 'coupons', v_coupon.id::text, v_c.school_id, '{}'::jsonb, p_user_id);
  return v_coupon;
end $$;

create or replace function public.issue_launch_coupon(p_campaign_slug text)
returns table (coupon_id uuid, token text, status public.coupon_status, redeemed_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v_uid uuid := (select auth.uid()); v_campaign uuid; v_coupon public.coupons;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  perform private.check_rate_limit('issue_launch_coupon', 20, 600);
  select c.id into v_campaign from public.campaigns c where c.slug = p_campaign_slug;
  if v_campaign is null then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  v_coupon := private.issue_coupon(v_uid, v_campaign);
  return query select v_coupon.id, v_coupon.token, v_coupon.status, v_coupon.redeemed_at;
end $$;

-- L3–L5: exactly-once redemption. The coupon row lock makes concurrent scans of one QR serialise:
-- the first returns 'redeemed', every later one 'already_used' with the original time.
create or replace function public.redeem_coupon(p_token text)
returns table (result public.scan_result, redeemed_at timestamptz, holder_first_name text, campaign_title text, campaign_id uuid)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_token text := substring(btrim(coalesce(p_token, '')) from '([A-Za-z0-9_-]{22})$');   -- raw token or https://…/coupon/<token>
  v_coupon public.coupons;
  v_c public.campaigns;
  v_first text;
  v_result public.scan_result;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  perform private.check_rate_limit('redeem_coupon', 120, 60);
  if v_token is not null then
    select * into v_coupon from public.coupons c where c.token = v_token for update;
  end if;
  if v_coupon.id is null then
    insert into public.coupon_scans (campaign_id, coupon_id, scanned_by, result, token_prefix)
    values (null, null, v_uid, 'invalid', left(coalesce(v_token, p_token), 6));
    return query select 'invalid'::public.scan_result, null::timestamptz, null::text, null::text, null::uuid;
    return;
  end if;
  select * into v_c from public.campaigns c where c.id = v_coupon.campaign_id;

  if v_coupon.campaign_id not in (select private.coordinated_campaign_ids()) or v_coupon.user_id = v_uid then
    v_result := 'not_authorized';                                   -- no scope, or a volunteer scanning their own coupon
  elsif v_c.status <> 'live' or (v_c.redeem_starts_at is not null and now() < v_c.redeem_starts_at)
        or (v_c.redeem_ends_at is not null and now() >= v_c.redeem_ends_at) then
    v_result := 'campaign_closed';
  elsif v_coupon.status = 'redeemed' then
    v_result := 'already_used';                                     -- L5 red screen with the redemption time
  elsif v_coupon.status = 'void' then
    v_result := 'invalid';
  else
    update public.coupons set status = 'redeemed', redeemed_at = now(), redeemed_by = v_uid   -- L4: time + volunteer id
    where id = v_coupon.id returning * into v_coupon;
    update public.campaigns set redeemed_count = redeemed_count + 1 where id = v_c.id;
    v_result := 'redeemed';
  end if;

  insert into public.coupon_scans (campaign_id, coupon_id, scanned_by, result, token_prefix)
  values (v_coupon.campaign_id, v_coupon.id, v_uid, v_result, left(v_token, 6));
  if v_result in ('redeemed', 'already_used') then
    select split_part(btrim(p.display_name), ' ', 1) into v_first from public.profiles p where p.id = v_coupon.user_id;
  end if;
  return query select v_result,
    case when v_result in ('redeemed', 'already_used') then v_coupon.redeemed_at end,
    v_first,
    case when v_result <> 'not_authorized' then v_c.title end,
    case when v_result <> 'not_authorized' then v_c.id end;
end $$;

-- What /coupon/[token] shows (product-ux UX-D20: a GET never redeems). Status only for the holder or a coordinator.
create or replace function public.coupon_public_info(p_token text)
returns table (campaign_title text, prize_label jsonb, status public.coupon_status, redeemed_at timestamptz,
               is_mine boolean, can_redeem boolean)
language sql stable security definer set search_path = ''
as $$
  select ca.title, ca.prize_label,
         case when c.user_id = (select auth.uid()) or c.campaign_id in (select private.coordinated_campaign_ids()) then c.status end,
         case when c.user_id = (select auth.uid()) or c.campaign_id in (select private.coordinated_campaign_ids()) then c.redeemed_at end,
         coalesce(c.user_id = (select auth.uid()), false),
         c.status = 'active' and c.campaign_id in (select private.coordinated_campaign_ids())
           and c.user_id is distinct from (select auth.uid())
  from public.coupons c join public.campaigns ca on ca.id = c.campaign_id
  where c.token = substring(btrim(coalesce(p_token, '')) from '([A-Za-z0-9_-]{22})$')
$$;

create or replace function public.void_coupon(p_coupon_id uuid, p_reason text default null, p_reinstate boolean default false)
returns public.coupon_status language plpgsql security definer set search_path = ''
as $$
declare v_coupon public.coupons; v_school uuid;
begin
  p_reinstate := coalesce(p_reinstate, false);
  select * into v_coupon from public.coupons where id = p_coupon_id for update;
  if not found then raise exception 'coupon_not_found' using errcode = 'P0002'; end if;
  select c.school_id into v_school from public.campaigns c where c.id = v_coupon.campaign_id;
  if not (private.is_admin() or (not p_reinstate and private.is_school_admin_of(v_school))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_reinstate then
    update public.coupons set status = 'active', voided_at = null, voided_by = null, void_reason = null where id = p_coupon_id;
    update public.campaigns set issued_count = issued_count + 1 where id = v_coupon.campaign_id;
  else
    update public.coupons set status = 'void', voided_at = now(), voided_by = (select auth.uid()), void_reason = left(p_reason, 300)
    where id = p_coupon_id;
    update public.campaigns set issued_count = issued_count - 1 where id = v_coupon.campaign_id;   -- stock returns
  end if;
  perform private.audit(case when p_reinstate then 'coupon.reinstate' else 'coupon.void' end, 'coupons', p_coupon_id::text, v_school,
    jsonb_build_object('reason', left(p_reason, 300)));
  return case when p_reinstate then 'active'::public.coupon_status else 'void'::public.coupon_status end;
end $$;

create or replace function public.campaign_live_stats(p_campaign_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'status', c.status, 'issued', c.issued_count, 'redeemed', c.redeemed_count, 'max', c.max_coupons,
    'active', (select count(*) from public.coupons x where x.campaign_id = c.id and x.status = 'active'),
    'scans_5m', (select count(*) from public.coupon_scans s where s.campaign_id = c.id and s.scanned_at > now() - interval '5 minutes'),
    'by_result_5m', (select coalesce(jsonb_object_agg(q.result::text, q.n), '{}'::jsonb)
                     from (select s.result, count(*) as n from public.coupon_scans s
                           where s.campaign_id = c.id and s.scanned_at > now() - interval '5 minutes' group by s.result) q),
    'my_redeemed', (select count(*) from public.coupon_scans s where s.campaign_id = c.id
                    and s.scanned_by = (select auth.uid()) and s.result = 'redeemed'))
  from public.campaigns c
  where c.id = p_campaign_id
    and (c.id in (select private.coordinated_campaign_ids()) or c.school_id = (select private.school_admin_school_id()))
$$;
