-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 07/14 · onboarding, verification, grants, committee, consent, tokens, Telegram, privacy

create or replace function public.complete_onboarding(
  p_role public.app_role,
  p_first_name text,
  p_last_name text,
  p_school_id uuid default null,
  p_grade smallint default null,
  p_birth_year smallint default null,
  p_locale text default null,
  p_join_code text default null,
  p_campaign_slug text default null,
  p_invite_code text default null,
  p_staff_title text default null,
  p_patronymic text default null,
  p_accept_terms boolean default false,
  p_privacy_version text default null)
returns public.profiles
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles;
  v_school public.schools;
  v_campaign public.campaigns;
  v_invite public.committee_invites;
  v_via text;
  v_email text;
  v_confirmed boolean;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then raise exception 'profile_missing' using errcode = 'P0001'; end if;
  if v_profile.onboarded_at is not null then raise exception 'already_onboarded' using errcode = 'P0001'; end if;
  if not coalesce(p_accept_terms, false) then raise exception 'terms_required' using errcode = 'P0001'; end if;
  if coalesce(char_length(btrim(p_first_name)), 0) not between 1 and 60
     or coalesce(char_length(btrim(p_last_name)), 0) not between 1 and 60 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if p_birth_year is not null and (p_birth_year < 1940 or p_birth_year > extract(year from now())::int) then
    raise exception 'invalid_birth_year' using errcode = '22023';
  end if;
  perform private.check_rate_limit('complete_onboarding', 10, 3600);   -- also slows join-code guessing
  select u.email, u.email_confirmed_at is not null into v_email, v_confirmed from auth.users u where u.id = v_uid;

  if p_role = 'student' then
    if p_campaign_slug is not null then
      select * into v_campaign from public.campaigns c
      where c.slug = p_campaign_slug and c.status = 'live'
        and (c.registration_starts_at is null or c.registration_starts_at <= now())
        and (c.registration_ends_at is null or c.registration_ends_at > now());
      if found then
        p_school_id := v_campaign.school_id;   -- the launch QR shown in the hall implies the school
        v_via := 'campaign';
      end if;
    end if;
    select * into v_school from public.schools s where s.id = p_school_id and s.is_active;
    if not found then raise exception 'school_required' using errcode = 'P0001'; end if;
    if p_grade is null or p_grade not between 1 and 12 then raise exception 'grade_required' using errcode = 'P0001'; end if;
    if v_via is null and p_join_code is not null and exists (
        select 1 from private.school_secrets ss
        where ss.school_id = v_school.id and ss.join_code_hash = private.sha256_hex(upper(btrim(p_join_code)))) then
      v_via := 'join_code';
    end if;
    if v_via is null and v_confirmed and split_part(lower(v_email), '@', 2) = any (v_school.email_domains) then
      v_via := 'email_domain';
    end if;
    update public.profiles set role = 'student', school_id = v_school.id, grade = p_grade,
      school_verified_at = case when v_via is not null then now() end, school_verified_via = v_via
    where id = v_uid;
  elsif p_role = 'teacher' then
    select * into v_school from public.schools s where s.id = p_school_id and s.is_active;
    if not found then raise exception 'school_required' using errcode = 'P0001'; end if;
    update public.profiles set role = 'teacher', school_id = v_school.id, grade = null,
      teacher_status = 'pending', teacher_status_changed_at = now(), staff_title = left(btrim(p_staff_title), 80),
      display_name = left(btrim(p_first_name) || coalesce(' ' || nullif(btrim(p_patronymic), ''), ''), 60)
    where id = v_uid;
    perform private.notify(p.id, 'teacher.verification_requested',
      jsonb_build_object('user_id', v_uid, 'name', btrim(p_first_name) || ' ' || btrim(p_last_name)), '/teacher/school')
    from public.profiles p
    where p.school_id = v_school.id and p.role = 'school_admin' and p.teacher_status = 'verified';
  elsif p_role = 'committee' then
    select * into v_invite from public.committee_invites ci
    where ci.code_hash = private.sha256_hex(upper(btrim(coalesce(p_invite_code, ''))))
      and ci.revoked_at is null and ci.expires_at > now() and ci.used_count < ci.max_uses
    for update;
    if not found then raise exception 'invite_invalid' using errcode = 'P0001'; end if;
    update public.committee_invites set used_count = used_count + 1 where id = v_invite.id;
    insert into public.committee_members (user_id, invite_id, institution_name)
    values (v_uid, v_invite.id, v_invite.institution_name)
    on conflict (user_id) do update set invite_id = excluded.invite_id, institution_name = excluded.institution_name, revoked_at = null;
    update public.profiles set role = 'committee', school_id = null, grade = null,
      display_name = left(btrim(p_first_name) || ' ' || btrim(p_last_name), 60)
    where id = v_uid;
  else
    raise exception 'role_not_allowed' using errcode = '42501';   -- school_admin/admin are never self-assigned
  end if;

  update public.profile_private set
    first_name = btrim(p_first_name), last_name = btrim(p_last_name), patronymic = nullif(btrim(p_patronymic), ''),
    birth_year = coalesce(p_birth_year, birth_year),
    author_display_default = case when p_role = 'student' then 'pseudonym'::public.author_display else 'name'::public.author_display end,
    terms_accepted_at = now(), privacy_version = left(p_privacy_version, 20),
    signup_campaign_id = coalesce(v_campaign.id, signup_campaign_id)
  where user_id = v_uid;                                 -- trigger derives "Аружан С." for students
  update public.profiles set onboarded_at = now(),
    locale = case when p_locale in ('ru', 'kk', 'en') then p_locale else locale end
  where id = v_uid;

  perform private.audit('onboarding.complete', 'profiles', v_uid::text, v_school.id,
    jsonb_build_object('role', p_role, 'school_verified_via', v_via));
  if v_campaign.id is not null then perform private.try_issue_signup_coupon(v_uid); end if;
  select * into v_profile from public.profiles where id = v_uid;
  return v_profile;
end $$;

create or replace function public.reapply_teacher(p_school_id uuid default null)
returns public.teacher_status language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_p public.profiles;
begin
  select * into v_p from public.profiles where id = v_uid for update;
  if not found or v_p.role <> 'teacher' or v_p.teacher_status <> 'rejected' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.check_rate_limit('reapply_teacher', 3, 86400);
  update public.profiles set teacher_status = 'pending', teacher_status_changed_at = now(),
    school_id = coalesce((select s.id from public.schools s where s.id = p_school_id and s.is_active), school_id)
  where id = v_uid;
  perform private.audit('teacher.reapply', 'profiles', v_uid::text, coalesce(p_school_id, v_p.school_id));
  return 'pending';
end $$;

create or replace function public.set_teacher_status(p_user_id uuid, p_status public.teacher_status, p_reason text default null)
returns public.teacher_status language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean := private.is_admin();
  v_t public.profiles;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_t from public.profiles where id = p_user_id for update;
  if not found or v_t.role not in ('teacher', 'school_admin') then raise exception 'not_a_teacher' using errcode = 'P0001'; end if;
  if p_user_id = v_uid then raise exception 'forbidden' using errcode = '42501'; end if;
  if not (v_admin or private.is_school_admin_of(v_t.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_t.role = 'school_admin' and not v_admin then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('verified', 'rejected', 'revoked') then raise exception 'invalid_status' using errcode = '22023'; end if;
  update public.profiles set teacher_status = p_status, teacher_status_changed_at = now(),
    role = case when p_status <> 'verified' then 'teacher'::public.app_role else role end
  where id = p_user_id;                                              -- transition checked by trigger
  perform private.notify(p_user_id, case when p_status = 'verified' then 'teacher.verified' else 'teacher.status_changed' end,
    jsonb_build_object('status', p_status, 'reason', left(p_reason, 300)), '/teacher');
  perform private.audit('teacher.status', 'profiles', p_user_id::text, v_t.school_id,
    jsonb_build_object('from', v_t.teacher_status, 'to', p_status, 'reason', left(p_reason, 300)));
  return p_status;
end $$;

create or replace function public.set_user_role(p_user_id uuid, p_role public.app_role)
returns public.app_role language plpgsql security definer set search_path = ''
as $$
declare v_t public.profiles;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_t from public.profiles where id = p_user_id for update;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if not ((p_role = 'school_admin' and v_t.role = 'teacher' and v_t.teacher_status = 'verified')
       or (p_role = 'teacher' and v_t.role = 'school_admin')) then
    raise exception 'role_change_not_supported' using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  perform private.notify(p_user_id, 'role.changed', jsonb_build_object('role', p_role), '/teacher');
  perform private.audit('role.change', 'profiles', p_user_id::text, v_t.school_id, jsonb_build_object('from', v_t.role, 'to', p_role));
  return p_role;
end $$;

create or replace function public.verify_student_membership(p_user_id uuid, p_verified boolean default true)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_t public.profiles;
begin
  p_verified := coalesce(p_verified, true);
  select * into v_t from public.profiles where id = p_user_id for update;
  if not found or v_t.role <> 'student' or v_t.school_id is null then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not (private.is_admin() or private.is_staff_of(v_t.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set
    school_verified_at = case when p_verified then coalesce(school_verified_at, now()) end,
    school_verified_via = case when p_verified then coalesce(school_verified_via, 'staff') end,
    committee_visible = p_verified and committee_visible
  where id = p_user_id;
  if not p_verified then
    update public.coordinator_grants set revoked_at = now(), revoked_by = (select auth.uid())
    where user_id = p_user_id and revoked_at is null;
  elsif v_t.school_verified_at is null then
    perform private.notify(p_user_id, 'membership.verified', '{}'::jsonb, '/home');
  end if;
  perform private.audit(case when p_verified then 'membership.verify' else 'membership.revoke' end,
    'profiles', p_user_id::text, v_t.school_id);
  return p_verified;
end $$;

create or replace function public.rotate_school_join_code(p_school_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_code text := private.random_base32(6);   -- 30 bits; guessing is rate-limited in complete_onboarding
begin
  if not (private.is_admin() or private.is_school_admin_of(p_school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into private.school_secrets (school_id, join_code_hash, rotated_at)
  values (p_school_id, private.sha256_hex(v_code), now())
  on conflict (school_id) do update set join_code_hash = excluded.join_code_hash, rotated_at = now();
  perform private.audit('school.join_code_rotate', 'schools', p_school_id::text, p_school_id);
  return v_code;   -- shown once: class chats, posters
end $$;

create or replace function public.grant_coordinator(p_user_id uuid, p_scope public.coordinator_scope, p_scope_id uuid,
  p_expires_at timestamptz default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target public.profiles;
  v_school uuid;
  v_allowed boolean;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_target from public.profiles where id = p_user_id;
  if not found or v_target.role <> 'student' or v_target.school_verified_at is null then
    raise exception 'target_must_be_verified_student' using errcode = 'P0001';   -- ROLE5 lives inside a student account
  end if;
  if p_scope = 'school' then
    v_school := (select s.id from public.schools s where s.id = p_scope_id);
    v_allowed := private.is_admin() or private.is_school_admin_of(p_scope_id);
  elsif p_scope = 'initiative' then
    v_school := (select i.school_id from public.initiatives i where i.id = p_scope_id);
    v_allowed := private.is_admin() or private.is_staff_of(v_school);
  else
    v_school := (select c.school_id from public.campaigns c where c.id = p_scope_id);
    v_allowed := private.is_admin() or private.is_school_admin_of(v_school);
  end if;
  if v_school is null then raise exception 'scope_not_found' using errcode = 'P0002'; end if;
  if not coalesce(v_allowed, false) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_target.school_id <> v_school then raise exception 'target_other_school' using errcode = 'P0001'; end if;

  select g.id into v_id from public.coordinator_grants g
  where g.user_id = p_user_id and g.scope = p_scope and g.scope_id = p_scope_id and g.revoked_at is null;
  if v_id is not null then
    update public.coordinator_grants set expires_at = p_expires_at, note = coalesce(left(p_note, 200), note) where id = v_id;
  else
    insert into public.coordinator_grants (user_id, scope, school_id, initiative_id, campaign_id, granted_by, expires_at, note)
    values (p_user_id, p_scope,
            case when p_scope = 'school' then p_scope_id end,
            case when p_scope = 'initiative' then p_scope_id end,
            case when p_scope = 'campaign' then p_scope_id end,
            v_uid, p_expires_at, left(p_note, 200))
    returning id into v_id;
    perform private.notify(p_user_id, 'coordinator.granted', jsonb_build_object('scope', p_scope, 'scope_id', p_scope_id), '/scan');
  end if;
  perform private.audit('coordinator.grant', 'coordinator_grants', v_id::text, v_school,
    jsonb_build_object('user_id', p_user_id, 'scope', p_scope, 'scope_id', p_scope_id, 'expires_at', p_expires_at));
  return v_id;
end $$;

create or replace function public.revoke_coordinator(p_grant_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_g public.coordinator_grants; v_school uuid;
begin
  select * into v_g from public.coordinator_grants where id = p_grant_id for update;
  if not found then raise exception 'grant_not_found' using errcode = 'P0002'; end if;
  v_school := coalesce(v_g.school_id, (select i.school_id from public.initiatives i where i.id = v_g.initiative_id),
                       (select c.school_id from public.campaigns c where c.id = v_g.campaign_id));
  if not (private.is_admin() or coalesce(v_g.granted_by = (select auth.uid()), false) or private.is_school_admin_of(v_school)
          or (v_g.scope = 'initiative' and private.is_staff_of(v_school))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.coordinator_grants set revoked_at = coalesce(revoked_at, now()), revoked_by = (select auth.uid()) where id = p_grant_id;
  perform private.audit('coordinator.revoke', 'coordinator_grants', p_grant_id::text, v_school, jsonb_build_object('user_id', v_g.user_id));
end $$;

create or replace function public.create_committee_invite(p_institution_name text, p_max_uses int default 1, p_valid_days int default 30)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_code text := 'KOM-' || private.random_base32(4) || '-' || private.random_base32(4);
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.committee_invites (code_hash, code_hint, institution_name, created_by, max_uses, expires_at)
  values (private.sha256_hex(v_code), right(v_code, 4), btrim(p_institution_name), (select auth.uid()),
          greatest(1, least(coalesce(p_max_uses, 1), 100)),
          now() + make_interval(days => greatest(1, least(coalesce(p_valid_days, 30), 365))));
  perform private.audit('committee.invite_create', 'committee_invites', right(v_code, 4), null,
    jsonb_build_object('institution', p_institution_name, 'max_uses', p_max_uses));
  return v_code;   -- shown once
end $$;

create or replace function public.revoke_committee_member(p_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.committee_members set revoked_at = coalesce(revoked_at, now()) where user_id = p_user_id;
  delete from public.shortlists where owner_id = p_user_id;
  perform private.audit('committee.revoke', 'committee_members', p_user_id::text);
end $$;

create or replace function public.set_committee_visibility(p_visible boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_p public.profiles;
  v_pp public.profile_private;
  v_require boolean;
begin
  if p_visible is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select * into v_p from public.profiles where id = v_uid for update;
  if not found or v_p.role <> 'student' or v_p.school_verified_at is null then
    raise exception 'only_verified_students' using errcode = '42501';
  end if;
  if p_visible then
    select * into v_pp from public.profile_private where user_id = v_uid;
    select s.require_guardian_consent into v_require from public.schools s where s.id = v_p.school_id;
    -- birth_year only: treat as a minor until the calendar year the student turns 19 (conservative)
    if coalesce(v_require, true) and (v_pp.birth_year is null or extract(year from now())::int - v_pp.birth_year < 19)
       and v_pp.guardian_consent_at is null then
      raise exception 'guardian_consent_required' using errcode = 'P0001';
    end if;
  end if;
  update public.profiles set committee_visible = p_visible where id = v_uid;   -- false also clears shortlists (trigger)
  perform private.audit(case when p_visible then 'committee.opt_in' else 'committee.opt_out' end, 'profiles', v_uid::text, v_p.school_id);
  return p_visible;
end $$;

create or replace function public.record_guardian_consent(p_user_id uuid, p_granted boolean, p_method text default 'school_form',
  p_guardian_name text default null, p_guardian_contact text default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_t public.profiles;
begin
  select * into v_t from public.profiles where id = p_user_id;
  if not found or v_t.role <> 'student' then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not (private.is_admin() or private.is_staff_of(v_t.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_granted is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  if p_granted and coalesce(p_method, '') not in ('school_form', 'parent_online', 'adult_self') then
    raise exception 'invalid_method' using errcode = '22023';
  end if;
  update public.profile_private set
    guardian_consent_at = case when p_granted then now() end,
    guardian_consent_method = case when p_granted then p_method end,
    guardian_consent_recorded_by = case when p_granted then (select auth.uid()) end,
    guardian_name = coalesce(left(btrim(p_guardian_name), 120), guardian_name),
    guardian_contact = coalesce(left(btrim(p_guardian_contact), 120), guardian_contact)
  where user_id = p_user_id;
  if not p_granted then update public.profiles set committee_visible = false where id = p_user_id; end if;
  perform private.audit(case when p_granted then 'consent.record' else 'consent.withdraw' end,
    'profile_private', p_user_id::text, v_t.school_id, jsonb_build_object('method', p_method));
  return p_granted;
end $$;

-- Personal participant QR (F2.3, F6.3). Payload is not a URL on purpose: phone cameras show text only.
create or replace function public.get_my_participant_token()
returns text language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_token text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  insert into private.participant_tokens (user_id, token) values (v_uid, private.random_token(16))
  on conflict (user_id) do nothing;
  select pt.token into v_token from private.participant_tokens pt where pt.user_id = v_uid;
  return 'qadam:p:' || v_token;
end $$;

create or replace function public.rotate_participant_token()
returns text language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  perform private.check_rate_limit('rotate_participant_token', 10, 86400);
  insert into private.participant_tokens (user_id, token) values (v_uid, private.random_token(16))
  on conflict (user_id) do update set token = excluded.token, rotated_at = now();
  return public.get_my_participant_token();
end $$;

-- Telegram linking (F6.1): site -> one-time /start payload -> bot webhook (service role) consumes it.
create or replace function public.create_telegram_link_token()
returns text language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_token text := private.random_token(24);   -- 32 chars of [A-Za-z0-9_-]
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  perform private.check_rate_limit('telegram_link_token', 5, 600);
  delete from public.telegram_link_tokens where user_id = v_uid and consumed_at is null;
  insert into public.telegram_link_tokens (token_hash, user_id, expires_at)
  values (private.sha256_hex(v_token), v_uid, now() + interval '10 minutes');
  return v_token;   -- client opens https://t.me/<bot>?start=<token>
end $$;

create or replace function public.consume_telegram_link_token(p_token text, p_telegram_user_id bigint, p_chat_id bigint,
  p_username text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_row public.telegram_link_tokens; v_existing uuid;
begin
  select * into v_row from public.telegram_link_tokens t where t.token_hash = private.sha256_hex(coalesce(p_token, '')) for update;
  if not found or v_row.consumed_at is not null or v_row.expires_at < now() then
    raise exception 'token_invalid' using errcode = 'P0001';
  end if;
  select tl.user_id into v_existing from public.telegram_links tl where tl.telegram_user_id = p_telegram_user_id;
  if v_existing is not null and v_existing <> v_row.user_id then
    raise exception 'telegram_already_linked' using errcode = 'P0001';   -- one account per Telegram (L6)
  end if;
  insert into public.telegram_links (user_id, telegram_user_id, chat_id, username)
  values (v_row.user_id, p_telegram_user_id, p_chat_id, left(p_username, 64))
  on conflict (user_id) do update set telegram_user_id = excluded.telegram_user_id, chat_id = excluded.chat_id,
    username = excluded.username, linked_at = now(), is_blocked = false;
  update public.telegram_link_tokens set consumed_at = now(), consumed_by_telegram_user_id = p_telegram_user_id
  where token_hash = v_row.token_hash;
  perform private.notify(v_row.user_id, 'telegram.linked', '{}'::jsonb, '/me/settings');
  perform private.audit('telegram.link', 'telegram_links', v_row.user_id::text, null,
    jsonb_build_object('telegram_user_id', p_telegram_user_id), v_row.user_id);
  return v_row.user_id;
end $$;

create or replace function public.telegram_user_context(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid; v jsonb;
begin
  select tl.user_id into v_uid from public.telegram_links tl where tl.telegram_user_id = p_telegram_user_id and not tl.is_blocked;
  if v_uid is null then return null; end if;
  update public.telegram_links set last_interaction_at = now() where user_id = v_uid;
  insert into private.participant_tokens (user_id, token) values (v_uid, private.random_token(16)) on conflict (user_id) do nothing;
  select jsonb_build_object(
    'user_id', p.id, 'display_name', p.display_name, 'locale', p.locale, 'role', p.role,
    'participant_qr', 'qadam:p:' || (select pt.token from private.participant_tokens pt where pt.user_id = p.id),
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object('initiative_id', i.id, 'title', i.title, 'starts_at', i.starts_at,
                  'location', i.location, 'status', s.status) order by i.starts_at)
                from public.initiative_signups s join public.initiatives i on i.id = s.initiative_id
                where s.user_id = p.id and s.status in ('registered', 'waitlisted') and i.status = 'published' and i.ends_at > now()), '[]'::jsonb),
    'coupon', (select jsonb_build_object('token', c.token, 'status', c.status, 'campaign', ca.title, 'redeemed_at', c.redeemed_at)
               from public.coupons c join public.campaigns ca on ca.id = c.campaign_id
               where c.user_id = p.id and ca.status = 'live' order by c.issued_at desc limit 1))
  into v from public.profiles p where p.id = v_uid;
  return v;
end $$;

-- Privacy: export, deletion, "who viewed me", activity ----------------------------------------
create or replace function public.export_my_data()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  perform private.check_rate_limit('export_my_data', 5, 86400);
  perform private.audit('privacy.export', 'profiles', v_uid::text);
  return jsonb_build_object(
    'format', 'qadam-export-v1', 'exported_at', now(),
    'profile', (select to_jsonb(p) - 'search_tsv' from public.profiles p where p.id = v_uid),
    'private', (select to_jsonb(pp) from public.profile_private pp where pp.user_id = v_uid),
    'signups', coalesce((select jsonb_agg(to_jsonb(s)) from public.initiative_signups s where s.user_id = v_uid), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(to_jsonb(h)) from public.hours_ledger h where h.user_id = v_uid), '[]'::jsonb),
    'works', coalesce((select jsonb_agg(to_jsonb(w) - 'search_tsv') from public.works w where w.author_id = v_uid), '[]'::jsonb),
    'work_files', coalesce((select jsonb_agg(to_jsonb(f)) from public.work_files f join public.works w on w.id = f.work_id
                            where w.author_id = v_uid), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(r) - 'reviewer_id') from public.work_reviews r join public.works w on w.id = r.work_id
                         where w.author_id = v_uid), '[]'::jsonb),
    'certificates', coalesce((select jsonb_agg(to_jsonb(c) - 'snapshot') from public.certificates c where c.recipient_id = v_uid), '[]'::jsonb),
    'team_memberships', coalesce((select jsonb_agg(to_jsonb(tm)) from public.team_members tm where tm.user_id = v_uid), '[]'::jsonb),
    'team_applications', coalesce((select jsonb_agg(to_jsonb(a)) from public.team_applications a where a.applicant_id = v_uid), '[]'::jsonb),
    'coupons', coalesce((select jsonb_agg(to_jsonb(c)) from public.coupons c where c.user_id = v_uid), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n)) from public.notifications n where n.user_id = v_uid), '[]'::jsonb),
    'telegram', (select jsonb_build_object('linked_at', t.linked_at, 'username', t.username) from public.telegram_links t where t.user_id = v_uid),
    'coordinator_grants', coalesce((select jsonb_agg(to_jsonb(g)) from public.coordinator_grants g where g.user_id = v_uid), '[]'::jsonb),
    'reports_filed', coalesce((select jsonb_agg(to_jsonb(r)) from public.reports r where r.reporter_id = v_uid), '[]'::jsonb),
    'portfolio_views', coalesce((select jsonb_agg(jsonb_build_object('at', a.created_at, 'institution', a.details ->> 'institution'))
                                 from public.audit_log a where a.target_table = 'profiles' and a.target_id = v_uid::text
                                   and a.action = 'committee.view_student'), '[]'::jsonb));
end $$;

create or replace function public.request_account_deletion()
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_at timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  update public.profile_private set deletion_requested_at = coalesce(deletion_requested_at, now())
  where user_id = v_uid returning deletion_requested_at into v_at;
  perform private.audit('privacy.deletion_request', 'profiles', v_uid::text);
  return v_at;
end $$;

create or replace function public.cancel_account_deletion()
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  update public.profile_private set deletion_requested_at = null where user_id = v_uid;
  perform private.audit('privacy.deletion_cancel', 'profiles', v_uid::text);
end $$;

-- Service role only. Call, delete the returned Storage paths through the Storage API, sign the user out
-- everywhere, then auth.admin.deleteUser(id): FKs cascade the rest (solo works, signups, coupons...).
create or replace function public.prepare_account_deletion(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare r record; v_new_owner uuid; v_paths jsonb; v_cert_paths jsonb;
begin
  -- 0. Collect certificate PDF paths BEFORE step 1 nulls them, so the PDFs (which carry the name) get deleted.
  select coalesce(jsonb_agg(c.pdf_path), '[]'::jsonb) into v_cert_paths
  from public.certificates c where c.recipient_id = p_user_id and c.pdf_path is not null;
  -- 1. Certificates stay verifiable as "revoked at the owner's request" but lose the name (product-ux A9).
  update public.certificates set status = 'revoked', revoked_at = now(), revoke_reason = 'owner_request', pdf_path = null
  where recipient_id = p_user_id and status = 'issued';
  update public.certificates set recipient_name = '—', snapshot = snapshot - 'recipient_short' where recipient_id = p_user_id;
  -- 2. Teams owned by the user: hand over to the longest-standing member, else delete the team.
  for r in select t.id from public.teams t where t.owner_id = p_user_id loop
    select tm.user_id into v_new_owner from public.team_members tm
    where tm.team_id = r.id and tm.user_id <> p_user_id order by tm.is_lead desc, tm.joined_at limit 1;
    if v_new_owner is null then
      delete from public.teams where id = r.id;
    else
      update public.teams set owner_id = v_new_owner where id = r.id;
      update public.team_members set is_lead = true where team_id = r.id and user_id = v_new_owner;
    end if;
  end loop;
  -- 3. Team works stay with the team (author becomes the team owner); solo works go with the account.
  update public.works w set author_id = t.owner_id
  from public.teams t where t.id = w.team_id and w.author_id = p_user_id and t.owner_id <> p_user_id;
  -- 4. Storage objects to delete (never delete storage rows with SQL).
  select jsonb_build_object(
    'work-files', coalesce((select jsonb_agg(f.storage_path) from public.work_files f join public.works w on w.id = f.work_id
                            where w.author_id = p_user_id), '[]'::jsonb),
    'certificates', v_cert_paths,
    'avatars', coalesce((select jsonb_agg(p.avatar_path) from public.profiles p where p.id = p_user_id and p.avatar_path is not null), '[]'::jsonb))
  into v_paths;
  perform private.audit('privacy.deletion_prepare', 'profiles', p_user_id::text, null, '{}'::jsonb, null);
  return v_paths;
end $$;

create or replace function public.my_profile_views(p_limit int default 50)
returns table (viewed_at timestamptz, institution text)
language sql stable security definer set search_path = ''
as $$
  select a.created_at, coalesce(a.details ->> 'institution', '—')
  from public.audit_log a
  where a.target_table = 'profiles' and a.target_id = (select auth.uid())::text and a.action = 'committee.view_student'
  order by a.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

create or replace function public.touch_activity()
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_day date := (now() at time zone 'Asia/Almaty')::date;
begin
  if v_uid is null then return; end if;
  insert into public.activity_days (user_id, day, role, school_id)
  select p.id, v_day, p.role, p.school_id from public.profiles p where p.id = v_uid
  on conflict (user_id, day) do nothing;
  update public.profiles set last_active_on = v_day where id = v_uid and last_active_on is distinct from v_day;
end $$;
