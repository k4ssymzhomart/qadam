-- Δ3 · P3 · volunteering rules (docs/03 §6.7 items 1–13, prompts/P3-volunteering.md §5.2–§5.5).
-- Requirements: F2.1, F2.2, F2.3, F1.2, F4.1, F5.2, ROLE5, N6, N8, N9; rulings R8, R9, R28, R30.
-- Curators, grade limits, labels, the adult rule, hours per row and per day, corrections and disputes.
-- Lines marked "P3 gap" (G1–G5) fill what docs/03 leaves open; PROGRESS.md › P3 › Decisions lists them.

-- 1. New initiative columns ------------------------------------------------------------------------------
alter table public.initiatives
  add column preferred_curator_id uuid references public.profiles (id) on delete set null,
  add column grade_min smallint constraint initiatives_grade_min_ck check (grade_min between 1 and 12),
  add column grade_max smallint constraint initiatives_grade_max_ck check (grade_max between 1 and 12),
  add column category text not null default 'helping' constraint initiatives_category_ck check (category in
    ('ecology', 'helping', 'animals', 'science', 'it', 'sport', 'art', 'media', 'health', 'education', 'city', 'business')),
  add column off_campus boolean not null default false,
  add column adult_on_site boolean not null default false,
  add column organized_by_school boolean not null default false,
  add column curator_label text constraint initiatives_curator_label_ck check (char_length(curator_label) <= 160);
alter table public.initiatives
  add constraint initiatives_grades_ck check (grade_min is null or grade_max is null or grade_min <= grade_max);
create index initiatives_preferred_curator_idx on public.initiatives (preferred_curator_id);
grant insert (preferred_curator_id, grade_min, grade_max, category, off_campus, adult_on_site, organized_by_school)
  on public.initiatives to authenticated;
grant update (preferred_curator_id, grade_min, grade_max, category, off_campus, adult_on_site, organized_by_school)
  on public.initiatives to authenticated;                       -- curator_label: never granted (set by RPC/trigger)

-- P3 gap (US-VOL-18): state for dispute_hours (item 10). Never writable; who reads the message: G7 below.
alter table public.initiative_signups
  add column disputed_at timestamptz,
  add column dispute_message text constraint initiative_signups_dispute_message_ck check (char_length(dispute_message) <= 300);

-- 12. Covers dormant (R30) ---------------------------------------------------------------------------------
drop policy covers_insert on storage.objects;
drop policy covers_update on storage.objects;
revoke insert (cover_path), update (cover_path) on public.initiatives, public.hackathons from authenticated;

-- 2. Labels: a student organiser is never named ----------------------------------------------------------------
create or replace function private.compute_organizer_label(p_user_id uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select case when p.role in ('teacher', 'school_admin', 'admin')
              then left(p.display_name || coalesce(', ' || p.staff_title, ''), 160) end   -- students: null (Δ3)
  from public.profiles p where p.id = p_user_id
$$;
update public.initiatives set organizer_label = null where proposed_by_student and organizer_label is not null;

-- 3. Curators (R8, R28) ------------------------------------------------------------------------------------------
create or replace function private.can_curate_initiative(p_initiative_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select (select private.is_admin())
        or private.is_school_admin_of(i.school_id)
        or (private.is_staff_of(i.school_id)
            and (coalesce(i.created_by = (select auth.uid()), false) or coalesce(i.approved_by = (select auth.uid()), false)))
    from public.initiatives i where i.id = p_initiative_id), false)
$$;

-- Curated initiatives + live initiative/school grants (the bare organiser and whole-school staff branches are gone).
create or replace function private.coordinated_initiative_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select i.id from public.initiatives i
  where (select private.is_admin())
     or i.school_id = (select private.school_admin_school_id())
     or (i.school_id = (select private.staff_school_id())
         and (i.created_by = (select auth.uid()) or i.approved_by = (select auth.uid())))
     or exists (
       select 1 from public.coordinator_grants g
       where g.user_id = (select auth.uid()) and g.revoked_at is null
         and (g.expires_at is null or g.expires_at > now())
         and ((g.scope = 'initiative' and g.initiative_id = i.id) or (g.scope = 'school' and g.school_id = i.school_id)))
$$;

drop policy initiatives_select on public.initiatives;
create policy initiatives_select on public.initiatives for select to authenticated using (
  created_by = (select auth.uid())                                                     -- the proposer sees their drafts
  or school_id = (select private.staff_school_id())                                    -- staff: every initiative of the school
  or id in (select private.coordinated_initiative_ids())                               -- curators, grant holders, admin
  or (school_id = (select private.member_school_id())
      and status in ('published', 'completed', 'cancelled') and visibility in ('school', 'public'))
  or (visibility = 'public' and status in ('published', 'completed'))
);
drop policy initiatives_update on public.initiatives;
create policy initiatives_update on public.initiatives for update to authenticated
  using ((created_by = (select auth.uid()) and proposed_by_student and status in ('draft', 'pending_approval'))
         or private.can_curate_initiative(id)
         or (status = 'pending_approval' and school_id = (select private.staff_school_id())))
  with check ((created_by = (select auth.uid()) and proposed_by_student and status in ('draft', 'pending_approval'))
         or private.can_curate_initiative(id)
         or (status = 'pending_approval' and school_id = (select private.staff_school_id())));
drop policy initiatives_delete on public.initiatives;
create policy initiatives_delete on public.initiatives for delete to authenticated using (
  status = 'draft' and (created_by = (select auth.uid()) or private.can_curate_initiative(id)));

-- 2. Students never set the adult or the school-organiser flag; «Организатор: школа» is the school_admin's
create or replace function private.initiatives_before_write()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
declare v_role public.app_role; v_line text;
begin
  new.tags := private.normalize_tags(new.tags);
  if current_user = 'authenticated' then
    v_role := private.my_role();
    if tg_op = 'INSERT' then
      new.created_by := (select auth.uid());
      if v_role is distinct from 'admin' then new.school_id := private.member_school_id(); end if;
      new.proposed_by_student := (v_role = 'student');
      new.organizer_label := private.compute_organizer_label(new.created_by);
    end if;
    if new.proposed_by_student then   -- hours are set by the approving teacher (set_initiative_status)
      new.hours_awarded := case when tg_op = 'INSERT' then 0 else old.hours_awarded end;
    end if;
    if v_role = 'student' then        -- Δ3: students never set the adult flag or the school-organiser flag
      new.adult_on_site := case when tg_op = 'INSERT' then false else old.adult_on_site end;
      new.organized_by_school := case when tg_op = 'INSERT' then false else old.organized_by_school end;
      -- P3 gap G8: nor who else sees the action, nor whose seal goes on its certificates
      new.visibility := case when tg_op = 'INSERT' then 'school' else old.visibility end;
      new.partner_ids := case when tg_op = 'INSERT' then '{}'::uuid[] else old.partner_ids end;
      -- and what the form of a student does not have, the approving teacher would not see: the summary is the description
      new.tags := case when tg_op = 'INSERT' then '{}'::text[] else old.tags end;
      new.signup_deadline := case when tg_op = 'INSERT' then null else old.signup_deadline end;
      v_line := btrim(regexp_replace(new.description, '\s+', ' ', 'g'));
      new.summary := nullif(case when char_length(v_line) <= 280 then v_line
                                 else left(regexp_replace(left(v_line, 281), '\s\S*$', ''), 280) end, '');
    elsif new.organized_by_school and (tg_op = 'INSERT' or not old.organized_by_school)
          and not (private.is_admin() or coalesce(new.school_id = private.school_admin_school_id(), false)) then
      raise exception 'forbidden' using errcode = '42501';      -- «Организатор: школа» = school_admin or admin
    end if;
  elsif tg_op = 'INSERT' and new.organizer_label is null then
    new.organizer_label := private.compute_organizer_label(new.created_by);
  end if;
  return new;
end $$;

-- 2. A renamed curator is renamed on the initiatives they approved
create or replace function private.profiles_after_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.display_name is distinct from old.display_name or new.staff_title is distinct from old.staff_title then
    update public.works w set author_label = private.compute_author_label(w.author_id, w.author_display)
    where w.author_id = new.id and w.author_display = 'name';
    update public.initiatives i set organizer_label = private.compute_organizer_label(i.created_by)
    where i.created_by = new.id;
    update public.initiatives i set curator_label = left(new.display_name, 160)
    where i.approved_by = new.id and i.curator_label is distinct from left(new.display_name, 160);
  end if;
  if old.committee_visible and not new.committee_visible then
    delete from public.shortlists s where s.student_id = new.id;   -- consent withdrawn: forget shortlists
  end if;
  return null;
end $$;

-- 6. Nobody is promoted in the last two hours before the start
create or replace function private.promote_waitlist(p_initiative_id uuid)
returns int language plpgsql security definer set search_path = ''
as $$
declare v_i public.initiatives; v_free int; v_count int := 0; r record;
begin
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found or v_i.status <> 'published' or v_i.starts_at <= now() + interval '2 hours' then return 0; end if;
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

-- 3. Initiative-scope grants belong to the curator. P3 gap G2: N-23 names the initiative and the end of the grant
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
  v_title text;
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
    select i.school_id, i.title into v_school, v_title from public.initiatives i where i.id = p_scope_id;
    v_allowed := private.can_curate_initiative(p_scope_id);
  else
    select c.school_id, c.title into v_school, v_title from public.campaigns c where c.id = p_scope_id;
    v_allowed := private.is_admin() or private.is_school_admin_of(v_school);
  end if;
  if v_school is null then raise exception 'scope_not_found' using errcode = 'P0002'; end if;
  if not coalesce(v_allowed, false) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_target.school_id is distinct from v_school then raise exception 'target_other_school' using errcode = 'P0001'; end if;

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
    perform private.notify(p_user_id, 'coordinator.granted',
      jsonb_build_object('scope', p_scope, 'scope_id', p_scope_id, 'title', v_title, 'expires_at', p_expires_at), '/scan');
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
          or (v_g.scope = 'initiative' and private.can_curate_initiative(v_g.initiative_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.coordinator_grants set revoked_at = coalesce(revoked_at, now()), revoked_by = (select auth.uid()) where id = p_grant_id;
  perform private.audit('coordinator.revoke', 'coordinator_grants', p_grant_id::text, v_school, jsonb_build_object('user_id', v_g.user_id));
end $$;

-- 4. Statuses: curators, approval, the adult rule, proposals. P3 gap G1: cancelling cancels every signup
create or replace function public.set_initiative_status(p_initiative_id uuid, p_status public.initiative_status,
  p_reason text default null, p_hours numeric default null)
returns public.initiative_status language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_staff boolean;
  v_curator boolean;
  v_owner boolean;
  v_name text;
  v_payload jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found then raise exception 'initiative_not_found' using errcode = 'P0002'; end if;
  v_staff := private.is_admin() or private.is_staff_of(v_i.school_id);
  v_curator := private.can_curate_initiative(v_i.id);
  v_owner := coalesce(v_i.created_by = v_uid, false);
  if not (v_staff or v_owner) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status = v_i.status then return p_status; end if;
  if p_status = 'published' and not v_staff then raise exception 'approval_required' using errcode = '42501'; end if;
  if p_hours is not null and (p_hours < 0 or p_hours > 24) then raise exception 'invalid_hours' using errcode = '22023'; end if;

  if p_status = 'pending_approval' then                                  -- the organiser submits a proposal
    if not v_owner then raise exception 'forbidden' using errcode = '42501'; end if;
    if (select count(*) from public.initiatives o
        where o.created_by = v_uid and o.status = 'pending_approval' and o.id <> v_i.id) >= 2 then
      raise exception 'too_many_proposals' using errcode = 'P0001';
    end if;
    perform private.check_rate_limit('submit_proposal', 10, 86400);     -- P3 gap G8: each one notifies a teacher
  elsif p_status = 'published' then
    if v_i.status = 'draft' and v_i.proposed_by_student then              -- P3 gap G8: withdrawn, returned or never sent
      raise exception 'invalid_transition' using errcode = 'P0001';
    end if;
    if v_i.status <> 'pending_approval' and not v_curator then          -- approving a proposal: any verified staff
      raise exception 'forbidden' using errcode = '42501';             -- publishing a draft: a curator
    end if;
    if v_i.off_campus and v_i.format <> 'online' and not v_i.adult_on_site then
      raise exception 'adult_on_site_required' using errcode = 'P0001';
    end if;
  elsif p_status = 'cancelled' then
    if not (v_curator or (v_owner and v_i.status in ('draft', 'pending_approval'))) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  elsif p_status = 'completed' then
    if not v_curator then raise exception 'forbidden' using errcode = '42501'; end if;
    if now() < v_i.ends_at then raise exception 'not_finished_yet' using errcode = 'P0001'; end if;
  end if;                                                                 -- 'draft': owner withdraws or staff returns

  if p_status = 'published' then
    select p.display_name into v_name from public.profiles p where p.id = v_uid;
  end if;
  update public.initiatives set
    status = p_status,
    approved_by = case when p_status = 'published' then v_uid else approved_by end,
    approved_at = case when p_status = 'published' then now() else approved_at end,
    curator_label = case when p_status = 'published' then left(v_name, 160) else curator_label end,
    hours_awarded = case when p_status = 'published' and p_hours is not null then p_hours else hours_awarded end
  where id = p_initiative_id;                                          -- transition checked by trigger

  v_payload := jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title, 'starts_at', v_i.starts_at);
  if p_status = 'pending_approval' then                                  -- N-34
    if exists (select 1 from public.profiles p where p.id = v_i.preferred_curator_id and p.school_id = v_i.school_id
               and p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified') then
      perform private.notify(v_i.preferred_curator_id, 'initiative.proposed', v_payload, '/teacher/initiatives?seg=pending');
    else
      perform private.notify(p.id, 'initiative.proposed', v_payload, '/teacher/initiatives?seg=pending')
      from public.profiles p where p.school_id = v_i.school_id and p.role = 'school_admin' and p.teacher_status = 'verified';
    end if;
  elsif p_status = 'published' then
    if v_i.visibility <> 'private' then                                  -- N-07 to verified students
      perform private.notify(p.id, 'initiative.new', v_payload, '/volunteer/' || v_i.id)
      from public.profiles p
      where p.school_id = v_i.school_id and p.role = 'student' and p.school_verified_at is not null
        and p.id is distinct from v_i.created_by;
    end if;
    if v_i.proposed_by_student then                                      -- N-09 (P3 gap: curator name for the copy)
      perform private.notify(v_i.created_by, 'initiative.approved', v_payload || jsonb_build_object('name', v_name),
        '/volunteer/' || v_i.id);
    end if;
  elsif p_status = 'cancelled' then                                      -- N-05, then every signup is cancelled
    perform private.notify(s.user_id, 'initiative.cancelled', v_payload || jsonb_build_object('reason', left(p_reason, 300)),
      '/volunteer/' || v_i.id)
    from public.initiative_signups s where s.initiative_id = v_i.id and s.status <> 'cancelled' and s.confirmed_at is null;
    update public.initiative_signups s set status = 'cancelled', status_changed_at = now(),  -- P3 gap (docs/01 §7.3): every
      attended_at = null, attendance_method = null, attendance_marked_by = null, hours = null -- signup, marked ones included
    where s.initiative_id = v_i.id and s.status <> 'cancelled' and s.confirmed_at is null;
  elsif p_status = 'draft' and v_i.status = 'pending_approval' and not v_owner then           -- N-10
    perform private.notify(v_i.created_by, 'initiative.returned', v_payload || jsonb_build_object('reason', left(p_reason, 300)),
      '/volunteer/' || v_i.id);
  end if;
  perform private.audit('initiative.status', 'initiatives', v_i.id::text, v_i.school_id,
    jsonb_build_object('from', v_i.status, 'to', p_status, 'reason', left(p_reason, 300)));
  return p_status;
end $$;

-- 1. Grade limits. P3 gap G2: N-02 carries the position in the queue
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
  v_grade smallint;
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

  if v_i.grade_min is not null or v_i.grade_max is not null then
    select p.grade into v_grade from public.profiles p where p.id = v_uid;
    if v_grade is null or v_grade < coalesce(v_i.grade_min, 1) or v_grade > coalesce(v_i.grade_max, 12) then
      raise exception 'grade_out_of_range' using errcode = 'P0001';
    end if;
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
    jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title, 'starts_at', v_i.starts_at, 'location', v_i.location,
      'position', private.waitlist_position(v_s.id)),
    '/volunteer/' || v_i.id);
  return query select v_s.id, v_s.status, private.waitlist_position(v_s.id);
end $$;

-- 7. From one hour before the start; nobody marks themselves. P3 gap G5: outsiders leak no identity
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
  if now() < v_i.starts_at - interval '1 hour' then raise exception 'too_early' using errcode = 'P0001'; end if;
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
  if v_target = v_uid then raise exception 'cannot_mark_self' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = v_target and p.role = 'student'
                 and p.school_id = v_i.school_id and p.school_verified_at is not null) then
    return query select 'invalid_token'::text, null::uuid, null::uuid, null::text, null::text, null::smallint, null::public.signup_status;
    return;
  end if;

  select * into v_s from public.initiative_signups s where s.initiative_id = p_initiative_id and s.user_id = v_target for update;
  v_exists := found;
  if not v_exists or v_s.status in ('cancelled', 'waitlisted') then
    if p_allow_walk_in and p_present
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

-- 8. Confirmation: curators only, after the end, no-shows + completed on a full list, 8 h per student per Almaty day
drop function public.confirm_attendance(uuid, uuid[], numeric);
create function public.confirm_attendance(p_initiative_id uuid, p_signup_ids uuid[] default null, p_hours numeric default null)
returns table (signup_id uuid, user_id uuid, hours numeric, certificate_code text, capped boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_day date;
  v_hours numeric;
  v_booked numeric;
  v_capped boolean;
  v_cert public.certificates;
  v_count int := 0;
  v_no_show int := 0;
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found then raise exception 'initiative_not_found' using errcode = 'P0002'; end if;
  if not private.can_curate_initiative(v_i.id) then raise exception 'forbidden' using errcode = '42501'; end if;   -- R8
  if v_i.status not in ('published', 'completed') then raise exception 'initiative_not_started' using errcode = 'P0001'; end if;
  if now() < v_i.ends_at then raise exception 'initiative_not_finished' using errcode = 'P0001'; end if;
  if p_hours is not null and (p_hours < 0 or p_hours > 24) then raise exception 'invalid_hours' using errcode = '22023'; end if;
  v_day := (v_i.starts_at at time zone 'Asia/Almaty')::date;

  for r in select s.* from public.initiative_signups s
           where s.initiative_id = p_initiative_id and s.status = 'attended' and s.confirmed_at is null
             and (p_signup_ids is null or s.id = any (p_signup_ids))
           order by s.user_id                                            -- one order for the locks below
           for update loop
    -- P3 gap G9: two confirmations of one day wait for each other here, or each would miss the other's hours
    perform pg_advisory_xact_lock(hashtextextended(r.user_id::text || v_day::text, 0));
    v_hours := coalesce(p_hours, r.hours, v_i.hours_awarded);
    select coalesce(sum(h.hours), 0) into v_booked
    from public.hours_ledger h join public.initiatives oi on oi.id = h.initiative_id
    where h.user_id = r.user_id and (oi.starts_at at time zone 'Asia/Almaty')::date = v_day;
    v_capped := v_hours > greatest(8 - v_booked, 0);
    if v_capped then v_hours := greatest(8 - v_booked, 0); end if;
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
    v_count := v_count + 1;
    signup_id := r.id; user_id := r.user_id; hours := v_hours; certificate_code := v_cert.code; capped := v_capped;
    return next;
  end loop;

  if p_signup_ids is null then                                            -- full list: no-shows, then completed
    update public.initiative_signups s set status = 'no_show', status_changed_at = now()
    where s.initiative_id = v_i.id and s.status = 'registered';
    get diagnostics v_no_show = row_count;
    update public.initiatives i set status = 'completed' where i.id = v_i.id and i.status = 'published';
  end if;
  perform private.audit('attendance.confirm', 'initiatives', v_i.id::text, v_i.school_id,
    jsonb_build_object('signup_ids', p_signup_ids, 'hours', p_hours, 'confirmed', v_count, 'no_show', v_no_show));
end $$;

-- 9. Per-row hours before confirmation (Must) -----------------------------------------------------------------------
create function public.set_signup_hours(p_signup_id uuid, p_hours numeric, p_reason text)
returns numeric language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_s public.initiative_signups; v_school uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_s from public.initiative_signups where id = p_signup_id for update;
  if not found or not private.can_curate_initiative(v_s.initiative_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_s.confirmed_at is not null then raise exception 'signup_already_confirmed' using errcode = 'P0001'; end if;
  if p_hours is null or p_hours < 0 or p_hours > 24 then raise exception 'invalid_hours' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  update public.initiative_signups set hours = round(p_hours, 1) where id = p_signup_id;
  select i.school_id into v_school from public.initiatives i where i.id = v_s.initiative_id;
  perform private.audit('hours.set', 'initiative_signups', p_signup_id::text, v_school,
    jsonb_build_object('user_id', v_s.user_id, 'from', v_s.hours, 'to', round(p_hours, 1), 'reason', left(btrim(p_reason), 300)));
  return round(p_hours, 1);
end $$;

-- 10. Should: corrections after confirmation (school_admin, 7 days) and disputes (student, once per signup) ----------
create function public.adjust_hours(p_signup_id uuid, p_hours numeric, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_s public.initiative_signups;
  v_i public.initiatives;
  v_current numeric;
  v_delta numeric;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_s from public.initiative_signups where id = p_signup_id for update;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = v_s.initiative_id;
  if not (private.is_admin() or private.is_school_admin_of(v_i.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_s.confirmed_at is null or v_s.confirmed_at < now() - interval '7 days' then
    raise exception 'forbidden' using errcode = '42501';                 -- unconfirmed rows use set_signup_hours
  end if;
  if p_hours is null or p_hours < 0 or p_hours > 24 then raise exception 'invalid_hours' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_note)), 0) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  select coalesce(sum(h.hours), 0) into v_current from public.hours_ledger h
  where h.user_id = v_s.user_id and h.initiative_id = v_s.initiative_id;   -- the confirmation row + earlier adjustments
  v_delta := round(p_hours, 1) - v_current;
  if v_delta <> 0 then
    insert into public.hours_ledger (user_id, school_id, initiative_id, signup_id, hours, kind, note, approved_by)
    values (v_s.user_id, v_i.school_id, v_i.id, null, v_delta, 'adjustment', left(btrim(p_note), 500), v_uid);
    update public.initiative_signups set hours = round(p_hours, 1) where id = p_signup_id;
  end if;
  perform private.audit('hours.adjust', 'initiative_signups', p_signup_id::text, v_i.school_id,
    jsonb_build_object('user_id', v_s.user_id, 'from', v_current, 'to', round(p_hours, 1), 'note', left(btrim(p_note), 300)));
end $$;

create function public.dispute_hours(p_signup_id uuid, p_message text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_s public.initiative_signups;
  v_i public.initiatives;
  v_curator uuid;
  v_payload jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_s from public.initiative_signups where id = p_signup_id for update;
  if not found or v_s.user_id is distinct from v_uid or v_s.confirmed_at is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_s.disputed_at is not null then raise exception 'already_reported' using errcode = 'P0001'; end if;
  if coalesce(char_length(btrim(p_message)), 0) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  update public.initiative_signups set disputed_at = now(), dispute_message = left(btrim(p_message), 300) where id = p_signup_id;
  select * into v_i from public.initiatives where id = v_s.initiative_id;
  v_payload := jsonb_build_object('initiative_id', v_i.id, 'signup_id', v_s.id, 'title', v_i.title);   -- no free text in payloads
  select p.id into v_curator from public.profiles p
  where p.id = coalesce(v_i.approved_by, v_i.created_by) and p.school_id = v_i.school_id
    and p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified';
  if v_curator is not null then
    perform private.notify(v_curator, 'hours.dispute', v_payload, '/teacher/initiatives/' || v_i.id);
  else
    perform private.notify(p.id, 'hours.dispute', v_payload, '/teacher/initiatives/' || v_i.id)
    from public.profiles p where p.school_id = v_i.school_id and p.role = 'school_admin' and p.teacher_status = 'verified';
  end if;
end $$;

-- 5. Date, time or place changed on a published initiative → N-04 to registered and waitlisted students ------------
create or replace function private.initiatives_after_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'published' and (new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at
      or new.location is distinct from old.location or new.online_url is distinct from old.online_url) then
    perform private.notify(s.user_id, 'initiative.changed',
      jsonb_build_object('initiative_id', new.id, 'title', new.title, 'starts_at', new.starts_at, 'old_starts_at', old.starts_at,
        'ends_at', new.ends_at, 'location', new.location, 'old_location', old.location,
        'changed', to_jsonb(array_remove(array[
          case when new.starts_at is distinct from old.starts_at then 'starts_at' end,
          case when new.ends_at is distinct from old.ends_at then 'ends_at' end,
          case when new.location is distinct from old.location then 'location' end,
          case when new.online_url is distinct from old.online_url then 'online_url' end], null))),
      '/volunteer/' || new.id)
    from public.initiative_signups s where s.initiative_id = new.id and s.status in ('registered', 'waitlisted');
  end if;
  return null;
end $$;
create trigger initiatives_after_change after update of starts_at, ends_at, location, online_url on public.initiatives
  for each row execute function private.initiatives_after_change();

-- 11. Reads ------------------------------------------------------------------------------------------------------------
drop view public.initiative_feed;
create view public.initiative_feed with (security_invoker = true) as
select i.id, i.school_id, i.title, i.summary, i.format, i.status, i.visibility, i.starts_at, i.ends_at, i.signup_deadline,
       i.location, i.capacity, i.registered_count, i.waitlist_count, i.hours_awarded, i.cover_path, i.tags,
       i.organizer_label, i.proposed_by_student,
       case when i.capacity is null then null else greatest(i.capacity - i.registered_count, 0) end as spots_left,
       (i.capacity is not null and i.registered_count >= i.capacity) as is_full,
       s.status as my_signup_status,
       i.category, i.organized_by_school, i.adult_on_site, i.curator_label,                                    -- Δ3
       i.category = any (coalesce((select p.interests from public.profiles p where p.id = (select auth.uid())), '{}'::text[]))
         as matches_interests,                                                                                 -- Δ3
       i.waitlist_enabled, i.grade_min, i.grade_max, i.off_campus,                                             -- P3 gap
       s.confirmed_at as my_confirmed_at,                                                                      -- P3 gap
       case when s.status = 'waitlisted' then private.waitlist_position(s.id) end as my_waitlist_position     -- P3 gap
from public.initiatives i
left join public.initiative_signups s on s.initiative_id = i.id and s.user_id = (select auth.uid());
grant select on public.initiative_feed to authenticated;

drop function public.showcase_initiatives(timestamptz, timestamptz, public.initiative_format, boolean, uuid, text, int, int);
create function public.showcase_initiatives(p_from timestamptz default null, p_to timestamptz default null,
  p_format public.initiative_format default null, p_has_spots boolean default null, p_school_id uuid default null,
  p_query text default null, p_limit int default 24, p_offset int default 0)
returns table (id uuid, title text, summary text, format public.initiative_format, status public.initiative_status,
               starts_at timestamptz, ends_at timestamptz, location text, capacity int, registered_count int, spots_left int,
               organizer_label text, school jsonb, cover_path text, tags text[],
               category text, organized_by_school boolean, adult_on_site boolean, curator_label text)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.title, i.summary, i.format, i.status, i.starts_at, i.ends_at, i.location, i.capacity, i.registered_count,
         case when i.capacity is null then null else greatest(i.capacity - i.registered_count, 0) end,
         i.organizer_label, jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en), i.cover_path, i.tags,
         i.category, i.organized_by_school, i.adult_on_site, i.curator_label
  from public.initiatives i join public.schools s on s.id = i.school_id
  where i.status in ('published', 'completed') and i.visibility = 'public'
    and (p_from is null or i.ends_at >= p_from) and (p_to is null or i.starts_at <= p_to)
    and (p_format is null or i.format = p_format)
    and (p_has_spots is null or not p_has_spots or i.capacity is null or i.registered_count < i.capacity)
    and (p_school_id is null or i.school_id = p_school_id)
    and (coalesce(btrim(p_query), '') = '' or i.search_tsv @@ private.prefix_tsquery(p_query)
         or i.title ilike '%' || private.escape_like(btrim(p_query)) || '%')
  order by (i.status = 'published' and i.ends_at >= now()) desc, i.starts_at
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0)
$$;

create or replace function public.showcase_initiative(p_initiative_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', i.id, 'title', i.title, 'summary', i.summary, 'description', i.description, 'format', i.format, 'status', i.status,
    'starts_at', i.starts_at, 'ends_at', i.ends_at, 'signup_deadline', i.signup_deadline, 'location', i.location,
    'capacity', i.capacity, 'registered_count', i.registered_count, 'hours_awarded', i.hours_awarded,
    'organizer_label', i.organizer_label, 'cover_path', i.cover_path, 'tags', i.tags,
    'category', i.category, 'organized_by_school', i.organized_by_school, 'adult_on_site', i.adult_on_site,
    'curator_label', i.curator_label,
    'school', jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en),
    'partners', coalesce((select jsonb_agg(jsonb_build_object('slug', pa.slug, 'name_ru', pa.name_ru, 'logo_path', pa.logo_path))
                          from public.partners pa where pa.id = any (i.partner_ids) and pa.is_active), '[]'::jsonb))
  from public.initiatives i join public.schools s on s.id = i.school_id
  where i.id = p_initiative_id and i.status in ('published', 'completed') and i.visibility = 'public'
$$;

-- P3 gap G2: N-08 says how many hours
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
  perform private.notify(p_recipient, 'certificate.issued',
    jsonb_build_object('code', v_cert.code, 'title', v_cert.title, 'kind', p_kind, 'hours', v_cert.hours), '/me/certificates');
  return v_cert;
end $$;

-- P3 gap G6 (P3-S24, N9): the meeting link of an online action is for its participants and staff. A row policy cannot hide
-- one column, so the column leaves the table grant and this function decides. A new column of `initiatives` that the app
-- reads needs its own `grant select (…)` from here on.
revoke select on public.initiatives from authenticated;
grant select (id, school_id, created_by, proposed_by_student, organizer_label, title, summary, description, format, status,
              visibility, starts_at, ends_at, signup_deadline, location, capacity, waitlist_enabled, hours_awarded, cover_path,
              tags, partner_ids, approved_by, approved_at, registered_count, waitlist_count, created_at, updated_at, search_tsv,
              preferred_curator_id, grade_min, grade_max, category, off_campus, adult_on_site, organized_by_school, curator_label)
  on public.initiatives to authenticated;

create function public.initiative_link(p_initiative_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select i.online_url from public.initiatives i
  where i.id = p_initiative_id
    and ((select private.is_admin())
         or private.is_staff_of(i.school_id)
         or i.created_by = (select auth.uid())
         or (i.school_id = (select private.member_school_id())            -- not after the school has removed the account
             and exists (select 1 from public.initiative_signups s
                         where s.initiative_id = i.id and s.user_id = (select auth.uid()) and s.status in ('registered', 'attended'))))
$$;
revoke execute on function public.initiative_link(uuid) from public, anon;
grant execute on function public.initiative_link(uuid) to authenticated, service_role;

-- P3 gap G7 (N8, ROLE5): coordinators read the participant list to mark it, so the hours and the words of a dispute leave the
-- table grant; the student and the curators read them here. Without an argument: my own signups.
revoke select on public.initiative_signups from authenticated;
grant select (id, initiative_id, user_id, status, registered_at, status_changed_at, attended_at, attendance_method,
              attendance_marked_by, confirmed_at, confirmed_by, created_at, updated_at, disputed_at)
  on public.initiative_signups to authenticated;
create function public.signup_details(p_initiative_id uuid default null)
returns table (signup_id uuid, hours numeric, dispute_message text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.hours, s.dispute_message from public.initiative_signups s
  where (p_initiative_id is null and s.user_id = (select auth.uid()))
     or (s.initiative_id = p_initiative_id
         and (s.user_id = (select auth.uid()) or (select private.can_curate_initiative(p_initiative_id))))
$$;
revoke execute on function public.signup_details(uuid) from public, anon;
grant execute on function public.signup_details(uuid) to authenticated, service_role;

-- The reason of an hours correction is a remark about a student for the school: committees and other teachers read the ledger,
-- not the remark. It stays in the audit log (adjust_hours).
revoke select on public.hours_ledger from authenticated;
grant select (id, user_id, school_id, initiative_id, signup_id, hours, kind, approved_by, created_at)
  on public.hours_ledger to authenticated;

-- P3 gap G10: the form chooses the id of a new action, so a second tap after a lost answer meets the first row
grant insert (id) on public.initiatives to authenticated;

-- P3 gap G8: cancelling an action also cancels the signups that were already marked
insert into private.status_transitions (machine, from_status, to_status, allowed_actors) values
  ('signup', 'attended', 'cancelled', 'system · set_initiative_status (before confirmation)'),
  ('signup', 'no_show', 'cancelled', 'system · set_initiative_status (before confirmation)');

-- Grants (§7.7): new and recreated functions start with no EXECUTE (0100 default privileges) ------------------------
grant execute on function private.can_curate_initiative(uuid) to anon, authenticated;        -- used inside RLS policies
grant execute on function private.waitlist_position(uuid) to authenticated;                  -- used inside initiative_feed
revoke execute on function public.confirm_attendance(uuid, uuid[], numeric) from public, anon;
revoke execute on function public.set_signup_hours(uuid, numeric, text) from public, anon;
revoke execute on function public.adjust_hours(uuid, numeric, text) from public, anon;
revoke execute on function public.dispute_hours(uuid, text) from public, anon;
grant execute on function public.confirm_attendance(uuid, uuid[], numeric), public.set_signup_hours(uuid, numeric, text),
  public.adjust_hours(uuid, numeric, text), public.dispute_hours(uuid, text) to authenticated, service_role;
revoke execute on function public.showcase_initiatives(timestamptz, timestamptz, public.initiative_format, boolean, uuid, text, int, int) from public;
grant execute on function public.showcase_initiatives(timestamptz, timestamptz, public.initiative_format, boolean, uuid, text, int, int)
  to anon, authenticated, service_role;
grant execute on function private.can_curate_initiative(uuid), private.initiatives_after_change() to service_role;
