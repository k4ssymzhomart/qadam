-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 04/14 · identity helpers, visibility predicates, notify/audit/rate limit

-- Who am I? ----------------------------------------------------------------------
create or replace function private.my_role()
returns public.app_role language sql stable security definer set search_path = ''
as $$ select p.role from public.profiles p where p.id = (select auth.uid()) $$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin') $$;

-- School of a verified teacher or school admin, else null.
create or replace function private.staff_school_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select p.school_id from public.profiles p
  where p.id = (select auth.uid()) and p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified'
$$;

create or replace function private.school_admin_school_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select p.school_id from public.profiles p
  where p.id = (select auth.uid()) and p.role = 'school_admin' and p.teacher_status = 'verified'
$$;

-- School of a *verified member* (verified student or verified staff), else null.
create or replace function private.member_school_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select p.school_id from public.profiles p
  where p.id = (select auth.uid())
    and ((p.role = 'student' and p.onboarded_at is not null and p.school_verified_at is not null)
      or (p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified'))
$$;

create or replace function private.is_student()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.role = 'student' and p.onboarded_at is not null and p.school_verified_at is not null)
$$;

create or replace function private.is_committee()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p join public.committee_members cm on cm.user_id = p.id
    where p.id = (select auth.uid()) and p.role = 'committee' and cm.revoked_at is null)
$$;

create or replace function private.my_team_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$ select tm.team_id from public.team_members tm where tm.user_id = (select auth.uid()) $$;

create or replace function private.my_led_team_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select t.id from public.teams t where t.owner_id = (select auth.uid())
  union
  select tm.team_id from public.team_members tm where tm.user_id = (select auth.uid()) and tm.is_lead
$$;

-- ROLE4: students the committee may see (empty set for everyone else).
create or replace function private.committee_visible_student_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select p.id from public.profiles p
  where p.role = 'student' and p.committee_visible and p.school_verified_at is not null
    and (select private.is_committee())
$$;

create or replace function private.staff_visible_user_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$ select p.id from public.profiles p where p.school_id = (select private.staff_school_id()) $$;

-- Initiatives I may coordinate: organiser, own-school staff, admin, or an active grant (initiative or school scope).
create or replace function private.coordinated_initiative_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select i.id from public.initiatives i
  where i.created_by = (select auth.uid())
     or i.school_id = (select private.staff_school_id())
     or (select private.is_admin())
     or exists (
       select 1 from public.coordinator_grants g
       where g.user_id = (select auth.uid()) and g.revoked_at is null
         and (g.expires_at is null or g.expires_at > now())
         and ((g.scope = 'initiative' and g.initiative_id = i.id) or (g.scope = 'school' and g.school_id = i.school_id)))
$$;

-- Campaigns whose coupons I may redeem (L3): campaign/school grant, own-school staff, admin.
create or replace function private.coordinated_campaign_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select c.id from public.campaigns c
  where c.school_id = (select private.staff_school_id())
     or (select private.is_admin())
     or exists (
       select 1 from public.coordinator_grants g
       where g.user_id = (select auth.uid()) and g.revoked_at is null
         and (g.expires_at is null or g.expires_at > now())
         and ((g.scope = 'campaign' and g.campaign_id = c.id) or (g.scope = 'school' and g.school_id = c.school_id)))
$$;

create or replace function private.can_upload_avatar()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p left join public.schools s on s.id = p.school_id
    where p.id = (select auth.uid())
      and (p.role in ('teacher', 'school_admin', 'committee', 'admin')
        or (p.role = 'student' and coalesce(s.allow_student_photos, false))))
$$;

create or replace function private.can_manage_initiative(p_initiative_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.initiatives i where i.id = p_initiative_id
    and (i.school_id = (select private.staff_school_id()) or (select private.is_admin())))
$$;

-- The single source of truth for "may this caller see this work (and its files)?" — used by RPCs and storage.
create or replace function private.can_view_work(p_work_id uuid)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  w record;
begin
  select wk.author_id, wk.team_id, wk.school_id, wk.status, wk.visibility, wk.is_hidden into w
  from public.works wk where wk.id = p_work_id;
  if not found then return false; end if;
  if v_uid is not null and (w.author_id = v_uid or (w.team_id is not null and exists (
      select 1 from public.team_members tm where tm.team_id = w.team_id and tm.user_id = v_uid))) then
    return true;
  end if;
  if private.is_admin() then return true; end if;
  if w.status <> 'draft' and w.school_id = private.staff_school_id() then return true; end if;  -- reviewers never see drafts
  if w.is_hidden or w.status <> 'reviewed' then return false; end if;                           -- showcase = reviewed only
  if w.visibility = 'public' then return true; end if;                                           -- guests included
  if w.visibility = 'school' and w.school_id = private.member_school_id() then return true; end if;
  if w.visibility = 'school' and exists (select 1 from private.committee_visible_student_ids() s where s = w.author_id) then
    return true;
  end if;
  return false;
end $$;

create or replace function private.can_edit_work(p_work_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.works w
    where w.id = p_work_id and w.status in ('draft', 'needs_revision')
      and (w.author_id = (select auth.uid())
        or (w.team_id is not null and exists (select 1 from public.team_members tm
              where tm.team_id = w.team_id and tm.user_id = (select auth.uid())))))
$$;

create or replace function private.can_view_certificate_owner(p_recipient_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(p_recipient_id = (select auth.uid()), false)
      or (select private.is_admin())
      or exists (select 1 from public.profiles p where p.id = p_recipient_id and p.school_id = (select private.staff_school_id()))
      or exists (select 1 from private.committee_visible_student_ids() s where s = p_recipient_id)
$$;

-- Null-safe predicates for plpgsql IF checks. `not (is_admin() or school_id = staff_school_id())` is NULL for
-- non-staff (the helper returns NULL), and `IF NULL` does NOT raise: always use these instead.
create or replace function private.is_staff_of(p_school_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select p_school_id is not null and coalesce(p_school_id = (select private.staff_school_id()), false) $$;

create or replace function private.is_school_admin_of(p_school_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select p_school_id is not null and coalesce(p_school_id = (select private.school_admin_school_id()), false) $$;

-- Labels shown to non-privileged viewers (N5) ------------------------------------
create or replace function private.student_display_name(p_first text, p_last text)
returns text language sql immutable parallel safe set search_path = ''
as $$
  select left(case
    when nullif(btrim(p_first), '') is null then 'Qadam'
    when nullif(btrim(p_last), '') is null then btrim(p_first)
    else btrim(p_first) || ' ' || upper(left(btrim(p_last), 1)) || '.'
  end, 60)
$$;

create or replace function private.compute_author_label(p_author_id uuid, p_display public.author_display)
returns text language sql stable security definer set search_path = ''
as $$
  select case p_display
    when 'name' then (select p.display_name from public.profiles p where p.id = p_author_id)
    when 'pseudonym' then (select coalesce(pp.pseudonym, 'qadam') from public.profile_private pp where pp.user_id = p_author_id)
    else null end   -- anonymous: the UI renders «Анонимный автор · <школа>»
$$;

create or replace function private.compute_organizer_label(p_user_id uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when p.role in ('teacher', 'school_admin', 'admin') then left(p.display_name || coalesce(', ' || p.staff_title, ''), 160)
    when pp.author_display_default = 'name' then p.display_name
    when pp.author_display_default = 'pseudonym' then pp.pseudonym
    else null end   -- null: «Ученическая инициатива»
  from public.profiles p left join public.profile_private pp on pp.user_id = p.id
  where p.id = p_user_id
$$;

create or replace function private.waitlist_position(p_signup_id uuid)
returns int language sql stable security definer set search_path = ''
as $$
  select case when s.status = 'waitlisted' then (
    select count(*)::int from public.initiative_signups o
    where o.initiative_id = s.initiative_id and o.status = 'waitlisted'
      and (o.registered_at, o.id) <= (s.registered_at, s.id)) end
  from public.initiative_signups s where s.id = p_signup_id
$$;

-- Side effects used by RPCs --------------------------------------------------------
-- In-app notification; marks it for Telegram fan-out when the user linked Telegram and did not mute the kind.
create or replace function private.notify(p_user_id uuid, p_kind text, p_payload jsonb default '{}'::jsonb, p_link text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_telegram boolean;
begin
  if p_user_id is null then return; end if;
  select tl.user_id is not null and not tl.is_blocked
     and coalesce(pp.notification_prefs ->> 'telegram', 'true') <> 'false'
     and not (coalesce(pp.notification_prefs -> 'telegram_muted', '[]'::jsonb) ? p_kind)
    into v_telegram
  from public.profiles p
  left join public.telegram_links tl on tl.user_id = p.id
  left join public.profile_private pp on pp.user_id = p.id
  where p.id = p_user_id;
  if not found then return; end if;
  insert into public.notifications (user_id, kind, payload, link, telegram_status)
  values (p_user_id, p_kind, coalesce(p_payload, '{}'::jsonb), p_link,
          case when coalesce(v_telegram, false) then 'pending' else 'skipped' end);
end $$;

create or replace function private.audit(p_action text, p_target_table text default null, p_target_id text default null,
  p_school_id uuid default null, p_details jsonb default '{}'::jsonb, p_actor uuid default null)
returns void language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor_id, actor_role, action, target_table, target_id, school_id, details)
  select a.id, (select p.role from public.profiles p where p.id = a.id), p_action, p_target_table, p_target_id, p_school_id,
         coalesce(p_details, '{}'::jsonb)
  from (select coalesce(p_actor, (select auth.uid())) as id) a
$$;

-- Fixed-window limiter (per user, per action). Raises SQLSTATE PT429 (PostgREST -> HTTP 429, UNVERIFIED).
create or replace function private.check_rate_limit(p_action text, p_max int, p_window_seconds int)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_window timestamptz;
  v_hits int;
begin
  if v_uid is null then return; end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into private.rate_limits as r (user_id, action, window_start, hits)
  values (v_uid, p_action, v_window, 1)
  on conflict (user_id, action, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;
  if v_hits > p_max then
    raise exception 'rate_limited' using errcode = 'PT429', hint = format('max %s per %s s', p_max, p_window_seconds);
  end if;
end $$;

create or replace function private.work_file_usage(p_work_id uuid, p_uploader uuid, out files_on_work int, out bytes_by_uploader bigint)
language sql stable security definer set search_path = ''
as $$
  select (select count(*)::int from public.work_files f where f.work_id = p_work_id),
         (select coalesce(sum(f.size_bytes), 0)::bigint from public.work_files f where f.uploaded_by = p_uploader)
$$;
