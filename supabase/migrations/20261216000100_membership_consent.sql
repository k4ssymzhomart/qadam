-- Δ2 · P2 · docs/03 §6.7 Δ2 [N9, N5, ROLE2, ROLE3; R26, R28, R29]

-- 1. Columns -----------------------------------------------------------------------------------------
alter table public.profiles
  add column subjects text[] not null default '{}',                    -- item 5: keys of src/config/subjects.ts
  add constraint profiles_subjects_ck check (cardinality(subjects) <= 15);
alter table public.profile_private
  add column consent_requested_at timestamptz,                          -- item 3
  add column school_admin_requested_at timestamptz,                     -- item 5
  add column membership_declined_at timestamptz;                        -- item 7

-- 2. Column grants: grade is staff-only (R26), avatar_path dormant (R29), subjects editable --------------
revoke update (grade, avatar_path) on public.profiles from authenticated;
grant update (subjects) on public.profiles to authenticated;

-- 3. Avatars dormant (item 6). The avatars bucket and its 1200 policies stay; they now admit nobody. ------
create or replace function private.can_upload_avatar()
returns boolean language sql stable security definer set search_path = ''
as $$ select false $$;                                                  -- Stage 2 restores the 0400 body

-- 4. Any later verification clears «Не наш ученик» (item 7): join code, staff, email domain, campaign ------
create or replace function private.profiles_membership_reset()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.profile_private set membership_declined_at = null
  where user_id = new.id and membership_declined_at is not null;
  return null;
end $$;
create trigger profiles_membership_reset after update of school_verified_at on public.profiles
  for each row when (old.school_verified_at is null and new.school_verified_at is not null)
  execute function private.profiles_membership_reset();

-- 5. Join code after onboarding (item 1) ----------------------------------------------------------------
create or replace function public.submit_school_join_code(p_join_code text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_p public.profiles;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_p from public.profiles where id = v_uid for update;
  if not found or v_p.role <> 'student' or v_p.onboarded_at is null or v_p.school_id is null then
    raise exception 'not_a_student' using errcode = 'P0001';
  end if;
  if v_p.school_verified_at is not null then raise exception 'already_verified' using errcode = 'P0001'; end if;
  perform private.check_rate_limit('complete_onboarding', 10, 3600);    -- shared limiter (docs/03 §8.12)
  if not exists (select 1 from private.school_secrets ss
                 where ss.school_id = v_p.school_id
                   and ss.join_code_hash = private.sha256_hex(upper(regexp_replace(coalesce(p_join_code, ''), '\s+', '', 'g')))) then
    return false;   -- wrong code: answered, not raised, or the limiter row would roll back with the error (§5.7 C2)
  end if;
  update public.profiles set school_verified_at = now(), school_verified_via = 'join_code' where id = v_uid;
  perform private.notify(v_uid, 'membership.verified', '{}'::jsonb, '/home');
  perform private.audit('membership.verify', 'profiles', v_uid::text, v_p.school_id, jsonb_build_object('via', 'join_code'));
  return true;
end $$;

-- 6. Guardian consent: the school's school_admin or admin only (item 2; CAP-A13, R28) --------------------
create or replace function public.record_guardian_consent(p_user_id uuid, p_granted boolean, p_method text default 'school_form',
  p_guardian_name text default null, p_guardian_contact text default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_t public.profiles;
begin
  select * into v_t from public.profiles where id = p_user_id;
  if not found or v_t.role <> 'student' then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_t.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_granted is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  if p_granted and coalesce(p_method, '') not in ('school_form', 'parent_online', 'adult_self') then
    raise exception 'invalid_method' using errcode = '22023';
  end if;
  update public.profile_private set
    guardian_consent_at = case when p_granted then now() end,
    guardian_consent_method = case when p_granted then p_method end,
    guardian_consent_recorded_by = case when p_granted then (select auth.uid()) end,
    guardian_name = coalesce(left(nullif(btrim(p_guardian_name), ''), 120), guardian_name),
    guardian_contact = coalesce(left(nullif(btrim(p_guardian_contact), ''), 120), guardian_contact),
    consent_requested_at = case when p_granted then null else consent_requested_at end
  where user_id = p_user_id;
  if not p_granted then update public.profiles set committee_visible = false where id = p_user_id; end if;
  if p_granted then perform private.notify(p_user_id, 'consent.recorded', '{}'::jsonb, '/me/settings?section=privacy'); end if;
  perform private.audit(case when p_granted then 'consent.record' else 'consent.withdraw' end,
    'profile_private', p_user_id::text, v_t.school_id, jsonb_build_object('method', p_method));
  return p_granted;
end $$;

-- 7. Consent request (item 3): the student asks; P7's daily job batches consent.requested to school_admins
create or replace function public.request_guardian_consent()
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_p public.profiles; v_pp public.profile_private; v_at timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_p from public.profiles where id = v_uid;
  if not found or v_p.role <> 'student' or v_p.onboarded_at is null or v_p.school_id is null then
    raise exception 'not_a_student' using errcode = 'P0001';
  end if;
  select * into v_pp from public.profile_private where user_id = v_uid for update;
  if v_pp.guardian_consent_at is not null then return v_pp.consent_requested_at; end if;   -- nothing to ask for
  if coalesce(v_pp.consent_requested_at > now() - interval '7 days', false) then
    raise exception 'rate_limited' using errcode = 'PT429';                                  -- once per 7 days
  end if;
  update public.profile_private set consent_requested_at = now() where user_id = v_uid
  returning consent_requested_at into v_at;
  return v_at;
end $$;

-- 8. Grade (item 4; R26) ----------------------------------------------------------------------------------
create or replace function public.set_student_grade(p_user_id uuid, p_grade smallint)
returns smallint language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_t public.profiles;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_t from public.profiles where id = p_user_id for update;
  if not found then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not (private.is_admin() or private.is_staff_of(v_t.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_t.role <> 'student' then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if p_grade is null or p_grade not between 1 and 12 then raise exception 'invalid_input' using errcode = '22023'; end if;
  if v_t.grade is not distinct from p_grade then return p_grade; end if;                  -- idempotent, no audit row
  update public.profiles set grade = p_grade,
    committee_visible = case when p_grade < 9 then false else committee_visible end      -- profiles_after_update clears shortlists
  where id = p_user_id;
  perform private.audit('profile.grade', 'profiles', p_user_id::text, v_t.school_id,
    jsonb_build_object('from', v_t.grade, 'to', p_grade));
  return p_grade;
end $$;

-- 9. Committee opt-in needs grade ≥ 9, checked before the consent gate (item 4; CAP-A8, US-PRIV-03) --------
-- (the 0700 body plus the grade check)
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
    if coalesce(v_p.grade, 0) < 9 then raise exception 'grade_too_low' using errcode = 'P0001'; end if;   -- Δ2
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

-- 10. «Не наш ученик» (item 7) ------------------------------------------------------------------------------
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
    update public.profile_private set membership_declined_at = now() where user_id = p_user_id;   -- no notification
  elsif v_t.school_verified_at is null then
    perform private.notify(p_user_id, 'membership.verified', '{}'::jsonb, '/home');
  end if;
  perform private.audit(case when p_verified then 'membership.verify'
                             when v_t.school_verified_at is not null then 'membership.revoke'
                             else 'membership.decline' end,
    'profiles', p_user_id::text, v_t.school_id);
  return p_verified;
end $$;

-- 11. set_user_role clears the «Завуч» request; 'teacher' on a requesting teacher declines it (item 5) ------
create or replace function public.set_user_role(p_user_id uuid, p_role public.app_role)
returns public.app_role language plpgsql security definer set search_path = ''
as $$
declare v_t public.profiles; v_requested boolean;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_t from public.profiles where id = p_user_id for update;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  update public.profile_private set school_admin_requested_at = null
  where user_id = p_user_id and school_admin_requested_at is not null
  returning true into v_requested;
  if p_role = 'teacher' and v_t.role = 'teacher' and coalesce(v_requested, false) then
    perform private.audit('role.change', 'profiles', p_user_id::text, v_t.school_id,
      jsonb_build_object('from', 'teacher', 'to', 'teacher', 'request', 'declined'));
    return 'teacher';
  end if;
  if not ((p_role = 'school_admin' and v_t.role = 'teacher' and v_t.teacher_status = 'verified')
       or (p_role = 'teacher' and v_t.role = 'school_admin')) then
    raise exception 'role_change_not_supported' using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  perform private.notify(p_user_id, 'role.changed', jsonb_build_object('role', p_role), '/teacher');
  perform private.audit('role.change', 'profiles', p_user_id::text, v_t.school_id, jsonb_build_object('from', v_t.role, 'to', p_role));
  return p_role;
end $$;

-- 12. complete_onboarding gains three teacher parameters (item 5). A longer list is a new overload: drop + create.
drop function public.complete_onboarding(public.app_role, text, text, uuid, smallint, smallint, text, text, text, text,
  text, text, boolean, text);
create function public.complete_onboarding(
  p_role public.app_role, p_first_name text, p_last_name text,
  p_school_id uuid default null, p_grade smallint default null, p_birth_year smallint default null,
  p_locale text default null, p_join_code text default null, p_campaign_slug text default null,
  p_invite_code text default null, p_staff_title text default null, p_patronymic text default null,
  p_accept_terms boolean default false, p_privacy_version text default null,
  p_display_name text default null, p_subjects text[] default null, p_request_school_admin boolean default false)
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
  v_display text;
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
    if p_display_name is not null and coalesce(char_length(btrim(p_display_name)), 0) not between 1 and 60 then
      raise exception 'name_required' using errcode = '22023';
    end if;
    v_display := coalesce(nullif(btrim(p_display_name), ''),
                          left(btrim(p_first_name) || coalesce(' ' || nullif(btrim(p_patronymic), ''), ''), 60));
    update public.profiles set role = 'teacher', school_id = v_school.id, grade = null,
      teacher_status = 'pending', teacher_status_changed_at = now(), staff_title = left(btrim(p_staff_title), 80),
      display_name = v_display,
      subjects = coalesce((private.normalize_tags(p_subjects))[1:15], '{}')
    where id = v_uid;
    if coalesce(p_request_school_admin, false) then
      update public.profile_private set school_admin_requested_at = now() where user_id = v_uid;
    end if;
    perform private.notify(p.id, 'teacher.verification_requested',
      jsonb_build_object('user_id', v_uid, 'name', v_display), '/teacher/school?view=teachers')   -- (c) display name, §12.2 link
    from public.profiles p
    where p.school_id = v_school.id and p.role = 'school_admin' and p.teacher_status = 'verified';
    if not found then                                                                            -- (d) no school_admin → every admin
      perform private.notify(a.id, 'teacher.verification_requested',
        jsonb_build_object('user_id', v_uid, 'name', v_display), '/admin')
      from public.profiles a where a.role = 'admin';
    end if;
  elsif p_role = 'committee' then
    select * into v_invite from public.committee_invites ci
    where ci.code_hash = private.sha256_hex(upper(btrim(coalesce(p_invite_code, ''))))
      and ci.revoked_at is null and ci.expires_at > now() and ci.used_count < ci.max_uses
    for update;
    if not found then raise exception 'invite_invalid' using errcode = 'P0001'; end if;
    update public.committee_invites set used_count = used_count + 1 where id = v_invite.id;
    insert into public.committee_members (user_id, invite_id, institution_name, position)
    values (v_uid, v_invite.id, v_invite.institution_name, nullif(left(btrim(p_staff_title), 120), ''))
    on conflict (user_id) do update set invite_id = excluded.invite_id, institution_name = excluded.institution_name,
      position = excluded.position, revoked_at = null;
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

-- 13. Grants (new and recreated functions are not executable by default, 0100) ---------------------------------
revoke execute on function public.submit_school_join_code(text), public.request_guardian_consent(),
  public.set_student_grade(uuid, smallint),
  public.complete_onboarding(public.app_role, text, text, uuid, smallint, smallint, text, text, text, text, text, text,
                             boolean, text, text, text[], boolean)
  from public, anon;
grant execute on function public.submit_school_join_code(text), public.request_guardian_consent(),
  public.set_student_grade(uuid, smallint),
  public.complete_onboarding(public.app_role, text, text, uuid, smallint, smallint, text, text, text, text, text, text,
                             boolean, text, text, text[], boolean)
  to authenticated, service_role;
