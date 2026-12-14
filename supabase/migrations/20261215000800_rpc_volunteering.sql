-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 08/14 · F2.1–F2.3, FLOW2, FLOW3

-- Fills free places from the waitlist (FIFO). Called by leave_initiative and when capacity grows.
create or replace function private.promote_waitlist(p_initiative_id uuid)
returns int language plpgsql security definer set search_path = ''
as $$
declare v_i public.initiatives; v_free int; v_count int := 0; r record;
begin
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found or v_i.status <> 'published' or v_i.starts_at <= now() then return 0; end if;
  v_free := case when v_i.capacity is null then 2147483647 else v_i.capacity - v_i.registered_count end;
  for r in select s.id, s.user_id from public.initiative_signups s
           where s.initiative_id = p_initiative_id and s.status = 'waitlisted'
           order by s.registered_at, s.id
           limit greatest(v_free, 0)
           for update loop
    update public.initiative_signups set status = 'registered', status_changed_at = now() where id = r.id;
    perform private.notify(r.user_id, 'signup.promoted',
      jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title, 'starts_at', v_i.starts_at), '/volunteer/' || v_i.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create or replace function public.set_initiative_status(p_initiative_id uuid, p_status public.initiative_status,
  p_reason text default null, p_hours numeric default null)
returns public.initiative_status language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_staff boolean;
  v_owner boolean;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found then raise exception 'initiative_not_found' using errcode = 'P0002'; end if;
  v_staff := private.is_admin() or private.is_staff_of(v_i.school_id);
  v_owner := coalesce(v_i.created_by = v_uid, false);
  if not (v_staff or v_owner) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status = v_i.status then return p_status; end if;
  if p_status = 'pending_approval' and not v_owner then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status = 'published' and not v_staff then raise exception 'approval_required' using errcode = '42501'; end if;
  if p_status = 'completed' and now() < v_i.ends_at then raise exception 'not_finished_yet' using errcode = 'P0001'; end if;
  if p_hours is not null and (p_hours < 0 or p_hours > 24) then raise exception 'invalid_hours' using errcode = '22023'; end if;

  update public.initiatives set
    status = p_status,
    approved_by = case when p_status = 'published' then v_uid else approved_by end,
    approved_at = case when p_status = 'published' then now() else approved_at end,
    hours_awarded = case when p_status = 'published' and p_hours is not null then p_hours else hours_awarded end
  where id = p_initiative_id;                                          -- transition checked by trigger

  if p_status = 'published' then
    if v_i.visibility <> 'private' then                               -- F5.2 "new action" to verified students
      perform private.notify(p.id, 'initiative.new',
        jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title, 'starts_at', v_i.starts_at), '/volunteer/' || v_i.id)
      from public.profiles p
      where p.school_id = v_i.school_id and p.role = 'student' and p.school_verified_at is not null
        and p.id is distinct from v_i.created_by;
    end if;
    if v_i.proposed_by_student then
      perform private.notify(v_i.created_by, 'initiative.approved', jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title),
        '/volunteer/' || v_i.id);
    end if;
  elsif p_status = 'cancelled' then
    perform private.notify(s.user_id, 'initiative.cancelled',
      jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title, 'reason', left(p_reason, 300)), '/volunteer/' || v_i.id)
    from public.initiative_signups s where s.initiative_id = v_i.id and s.status in ('registered', 'waitlisted');
  elsif p_status = 'draft' and v_i.status = 'pending_approval' and not v_owner then
    perform private.notify(v_i.created_by, 'initiative.returned',
      jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title, 'reason', left(p_reason, 300)), '/volunteer/' || v_i.id);
  end if;
  perform private.audit('initiative.status', 'initiatives', v_i.id::text, v_i.school_id,
    jsonb_build_object('from', v_i.status, 'to', p_status, 'reason', left(p_reason, 300)));
  return p_status;
end $$;

-- F2.2 one-click join. The initiative row lock serialises concurrent joins, so capacity can never be exceeded.
create or replace function public.join_initiative(p_initiative_id uuid)
returns table (signup_id uuid, status public.signup_status, waitlist_position int)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_s public.initiative_signups;
  v_exists boolean;
  v_new public.signup_status;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not private.is_student() then raise exception 'only_verified_students' using errcode = '42501'; end if;
  perform private.check_rate_limit('join_initiative', 30, 60);

  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found then raise exception 'initiative_not_found' using errcode = 'P0002'; end if;
  if v_i.status <> 'published' or v_i.school_id is distinct from private.member_school_id() then
    raise exception 'initiative_not_open' using errcode = 'P0001';
  end if;
  if coalesce(v_i.signup_deadline, v_i.starts_at) <= now() then raise exception 'signup_closed' using errcode = 'P0001'; end if;

  select * into v_s from public.initiative_signups s where s.initiative_id = p_initiative_id and s.user_id = v_uid;
  v_exists := found;
  if v_exists and v_s.status <> 'cancelled' then   -- idempotent: already in
    return query select v_s.id, v_s.status, private.waitlist_position(v_s.id);
    return;
  end if;

  if v_i.capacity is null or v_i.registered_count < v_i.capacity then
    v_new := 'registered';
  elsif v_i.waitlist_enabled then
    v_new := 'waitlisted';
  else
    raise exception 'initiative_full' using errcode = 'P0001';
  end if;

  if v_exists then   -- re-join after cancelling
    update public.initiative_signups set status = v_new, registered_at = now(), status_changed_at = now()
    where id = v_s.id returning * into v_s;
  else
    insert into public.initiative_signups (initiative_id, user_id, status)
    values (p_initiative_id, v_uid, v_new) returning * into v_s;
  end if;

  perform private.notify(v_uid, case when v_new = 'registered' then 'signup.registered' else 'signup.waitlisted' end,
    jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title, 'starts_at', v_i.starts_at, 'location', v_i.location),
    '/volunteer/' || v_i.id);
  return query select v_s.id, v_s.status, private.waitlist_position(v_s.id);
end $$;

create or replace function public.leave_initiative(p_initiative_id uuid)
returns table (status public.signup_status, promoted int)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_s public.initiative_signups;
  v_promoted int := 0;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found then raise exception 'initiative_not_found' using errcode = 'P0002'; end if;
  select * into v_s from public.initiative_signups s where s.initiative_id = p_initiative_id and s.user_id = v_uid for update;
  if not found or v_s.status = 'cancelled' then   -- idempotent
    return query select 'cancelled'::public.signup_status, 0;
    return;
  end if;
  if v_s.status not in ('registered', 'waitlisted') then raise exception 'cannot_leave_after_attendance' using errcode = 'P0001'; end if;
  if v_i.starts_at <= now() then raise exception 'event_started' using errcode = 'P0001'; end if;
  update public.initiative_signups set status = 'cancelled', status_changed_at = now() where id = v_s.id;
  if v_s.status = 'registered' then v_promoted := private.promote_waitlist(p_initiative_id); end if;
  return query select 'cancelled'::public.signup_status, v_promoted;
end $$;

-- F2.3 attendance: manual (p_user_id) or by scanning the participant QR (p_participant_token).
create or replace function public.mark_attendance(
  p_initiative_id uuid,
  p_user_id uuid default null,
  p_participant_token text default null,
  p_present boolean default true,
  p_allow_walk_in boolean default false)
returns table (result text, signup_id uuid, user_id uuid, display_name text, avatar_preset text, grade smallint,
               status public.signup_status)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_target uuid := p_user_id;
  v_s public.initiative_signups;
  v_exists boolean;
  v_method text := case when p_participant_token is not null then 'qr' else 'manual' end;
  v_result text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  p_present := coalesce(p_present, true);
  p_allow_walk_in := coalesce(p_allow_walk_in, false);
  if p_initiative_id is null or p_initiative_id not in (select private.coordinated_initiative_ids()) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.check_rate_limit('mark_attendance', 240, 60);
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if v_i.status not in ('published', 'completed') then raise exception 'initiative_not_active' using errcode = 'P0001'; end if;
  if now() < v_i.starts_at - interval '2 hours' then raise exception 'too_early' using errcode = 'P0001'; end if;
  if v_method = 'qr' and now() > v_i.ends_at + interval '6 hours' then raise exception 'qr_window_closed' using errcode = 'P0001'; end if;
  if now() > v_i.ends_at + interval '14 days' then raise exception 'attendance_window_closed' using errcode = 'P0001'; end if;

  if p_participant_token is not null then
    select pt.user_id into v_target from private.participant_tokens pt
    where pt.token = substring(btrim(p_participant_token) from '([A-Za-z0-9_-]{22})$');
    if v_target is null then
      return query select 'invalid_token'::text, null::uuid, null::uuid, null::text, null::text, null::smallint, null::public.signup_status;
      return;
    end if;
  end if;
  if v_target is null then raise exception 'user_required' using errcode = '22023'; end if;

  select * into v_s from public.initiative_signups s where s.initiative_id = p_initiative_id and s.user_id = v_target for update;
  v_exists := found;
  if not v_exists or v_s.status in ('cancelled', 'waitlisted') then
    if p_allow_walk_in and p_present
       and exists (select 1 from public.profiles p where p.id = v_target and p.role = 'student' and p.school_id = v_i.school_id)
       and (v_i.capacity is null or v_i.registered_count < v_i.capacity) then
      if v_exists then
        update public.initiative_signups set status = 'registered', registered_at = now(), status_changed_at = now()
        where id = v_s.id returning * into v_s;
      else
        insert into public.initiative_signups (initiative_id, user_id, status) values (p_initiative_id, v_target, 'registered')
        returning * into v_s;
      end if;
      v_method := 'walk_in';
    else
      v_result := 'not_registered';
    end if;
  end if;

  if v_result is null then
    if v_s.confirmed_at is not null then
      v_result := 'already_confirmed';
    elsif (p_present and v_s.status = 'attended') or (not p_present and v_s.status = 'no_show') then
      v_result := 'already_marked';
    else
      update public.initiative_signups set
        status = case when p_present then 'attended'::public.signup_status else 'no_show'::public.signup_status end,
        attended_at = case when p_present then now() end,
        attendance_method = case when p_present then v_method end,
        attendance_marked_by = v_uid, status_changed_at = now()
      where id = v_s.id returning * into v_s;
      v_result := 'marked';
    end if;
  end if;
  return query select v_result, v_s.id, v_target, p.display_name, p.avatar_preset, p.grade, v_s.status
               from public.profiles p where p.id = v_target;   -- name + avatar so the organiser can check the face
end $$;

-- FLOW3: a teacher confirms the list -> hours ledger + certificates (F4.1), idempotent.
create or replace function public.confirm_attendance(p_initiative_id uuid, p_signup_ids uuid[] default null, p_hours numeric default null)
returns table (signup_id uuid, user_id uuid, hours numeric, certificate_code text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_hours numeric;
  v_cert public.certificates;
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found then raise exception 'initiative_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_staff_of(v_i.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_i.status not in ('published', 'completed') or now() < v_i.starts_at then
    raise exception 'initiative_not_started' using errcode = 'P0001';
  end if;
  if p_hours is not null and (p_hours < 0 or p_hours > 24) then raise exception 'invalid_hours' using errcode = '22023'; end if;

  for r in select s.* from public.initiative_signups s
           where s.initiative_id = p_initiative_id and s.status = 'attended' and s.confirmed_at is null
             and (p_signup_ids is null or s.id = any (p_signup_ids))
           order by s.attended_at
           for update loop
    v_hours := coalesce(p_hours, r.hours, v_i.hours_awarded);
    update public.initiative_signups set confirmed_at = now(), confirmed_by = v_uid, hours = v_hours where id = r.id;
    if v_hours > 0 then
      insert into public.hours_ledger (user_id, school_id, initiative_id, signup_id, hours, kind, approved_by)
      values (r.user_id, v_i.school_id, v_i.id, r.id, v_hours, 'initiative', v_uid)
      on conflict (signup_id) do nothing;
    end if;
    v_cert := private.issue_certificate(
      case when v_hours > 0 then 'volunteer_hours'::public.certificate_kind else 'participation'::public.certificate_kind end,
      r.user_id, v_i.school_id, v_i.title, v_uid,
      p_initiative => v_i.id, p_signup => r.id, p_hours => v_hours, p_extra_partners => v_i.partner_ids);
    signup_id := r.id; user_id := r.user_id; hours := v_hours; certificate_code := v_cert.code;
    return next;
  end loop;
  perform private.audit('attendance.confirm', 'initiatives', v_i.id::text, v_i.school_id,
    jsonb_build_object('signup_ids', p_signup_ids, 'hours', p_hours));
end $$;
