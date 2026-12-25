-- P2 walkthrough fixes. Three functions as they were, each with one change; `create or replace` keeps their grants.

-- 1. A committee member (or admin) who corrects the legal name also corrects the name others see (P2-S18).
create or replace function private.profile_private_after_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.first_name is distinct from old.first_name or new.last_name is distinct from old.last_name then
    update public.profiles p set display_name = private.student_display_name(new.first_name, new.last_name)
    where p.id = new.user_id and p.role = 'student';
    -- Committee members and admins have no name field of their own: they are shown as complete_onboarding wrote them.
    update public.profiles p set display_name = left(new.first_name || ' ' || new.last_name, 60)
    where p.id = new.user_id and p.role in ('committee', 'admin') and new.first_name is not null and new.last_name is not null;
  end if;
  if tg_op = 'UPDATE' and new.pseudonym is distinct from old.pseudonym then
    update public.works w set author_label = private.compute_author_label(w.author_id, w.author_display)
    where w.author_id = new.user_id and w.author_display = 'pseudonym';
  end if;
  if tg_op = 'UPDATE' and (new.pseudonym is distinct from old.pseudonym
                           or new.author_display_default is distinct from old.author_display_default) then
    update public.initiatives i set organizer_label = private.compute_organizer_label(i.created_by)
    where i.created_by = new.user_id;
  end if;
  return null;
end $$;

-- 2. A coordinator grant given again after it had run out tells the student, like the first time (F1.3, ROLE5).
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
  v_until timestamptz;
  v_existed boolean;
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

  select g.id, g.expires_at into v_id, v_until from public.coordinator_grants g
  where g.user_id = p_user_id and g.scope = p_scope and g.scope_id = p_scope_id and g.revoked_at is null;
  v_existed := v_id is not null;
  if v_existed then
    update public.coordinator_grants set expires_at = p_expires_at, note = coalesce(left(p_note, 200), note) where id = v_id;
  else
    insert into public.coordinator_grants (user_id, scope, school_id, initiative_id, campaign_id, granted_by, expires_at, note)
    values (p_user_id, p_scope,
            case when p_scope = 'school' then p_scope_id end,
            case when p_scope = 'initiative' then p_scope_id end,
            case when p_scope = 'campaign' then p_scope_id end,
            v_uid, p_expires_at, left(p_note, 200))
    returning id into v_id;
  end if;
  -- A new grant, or one that had run out: for the student both are news. A longer or shorter live grant is not.
  if v_until <= now() or not v_existed then
    perform private.notify(p_user_id, 'coordinator.granted', jsonb_build_object('scope', p_scope, 'scope_id', p_scope_id), '/scan');
  end if;
  perform private.audit('coordinator.grant', 'coordinator_grants', v_id::text, v_school,
    jsonb_build_object('user_id', p_user_id, 'scope', p_scope, 'scope_id', p_scope_id, 'expires_at', p_expires_at));
  return v_id;
end $$;

-- 3. The platform admin cannot ask for the deletion of the own account (docs/01 §4, CAP-A10).
create or replace function public.request_account_deletion()
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_at timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;   -- CAP-A10
  update public.profile_private set deletion_requested_at = coalesce(deletion_requested_at, now())
  where user_id = v_uid returning deletion_requested_at into v_at;
  perform private.audit('privacy.deletion_request', 'profiles', v_uid::text);
  return v_at;
end $$;
