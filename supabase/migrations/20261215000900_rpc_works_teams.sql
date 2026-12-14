-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 09/14 · F3.1–F3.4, P2.1-ready

create or replace function public.submit_work(p_work_id uuid, p_reviewer_id uuid default null)
returns public.work_status language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_w public.works; v_reviewer uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found or not private.can_edit_work(p_work_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  -- product-ux SCR-S07: description >= 100 chars and at least one file or link
  if coalesce(char_length(btrim(coalesce(v_w.summary, '') || ' ' || coalesce(v_w.body, ''))), 0) < 100 then
    raise exception 'description_too_short' using errcode = 'P0001';
  end if;
  if jsonb_array_length(v_w.links) = 0 and not exists (select 1 from public.work_files f where f.work_id = p_work_id) then
    raise exception 'file_or_link_required' using errcode = 'P0001';
  end if;
  perform private.check_rate_limit('submit_work', 20, 3600);
  if p_reviewer_id is not null then
    select p.id into v_reviewer from public.profiles p
    where p.id = p_reviewer_id and p.school_id = v_w.school_id and p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified';
    if v_reviewer is null then raise exception 'reviewer_invalid' using errcode = 'P0001'; end if;
  end if;
  update public.works set status = 'submitted', submitted_at = now(),
    revision_count = revision_count + case when v_w.status = 'needs_revision' then 1 else 0 end,
    reviewer_id = coalesce(v_reviewer, reviewer_id)
  where id = p_work_id;
  -- Notify the chosen reviewer; otherwise the school admins (завучи) who triage the queue.
  perform private.notify(p.id, 'work.submitted', jsonb_build_object('work_id', v_w.id, 'title', v_w.title, 'type', v_w.type),
    '/teacher/reviews/' || v_w.id)
  from public.profiles p
  where p.id = coalesce(v_reviewer, v_w.reviewer_id)
     or (coalesce(v_reviewer, v_w.reviewer_id) is null and p.school_id = v_w.school_id
         and p.role = 'school_admin' and p.teacher_status = 'verified');
  return 'submitted';
end $$;

create or replace function public.withdraw_work(p_work_id uuid)
returns public.work_status language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_w public.works;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found or not (v_w.author_id = v_uid or exists (select 1 from public.team_members tm
                       where tm.team_id = v_w.team_id and tm.user_id = v_uid)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_w.status <> 'submitted' then raise exception 'not_withdrawable' using errcode = 'P0001'; end if;
  update public.works set status = 'draft' where id = p_work_id;
  return 'draft';
end $$;

-- F3.4 review: «На проверке» -> «Проверено» / «Нужна доработка»; grade 1–5; defence -> certificates (F4.1).
create or replace function public.review_work(p_work_id uuid, p_decision public.work_status, p_grade smallint default null,
  p_comment text default null, p_defended boolean default false)
returns table (status public.work_status, review_id uuid, certificate_codes text[])
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_w public.works;
  v_review public.work_reviews;
  v_codes text[] := '{}';
  v_cert public.certificates;
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found then raise exception 'work_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_staff_of(v_w.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  p_defended := coalesce(p_defended, false);
  if p_decision not in ('needs_revision', 'reviewed') then raise exception 'invalid_decision' using errcode = '22023'; end if;
  if not (v_w.status = 'submitted'
       or (v_w.status = 'reviewed' and p_decision = 'reviewed' and p_defended and v_w.defended_at is null)   -- record a defence later
       or (v_w.status = 'reviewed' and p_decision = 'needs_revision')) then                                  -- reopen
    raise exception 'not_reviewable' using errcode = 'P0001';
  end if;
  if p_decision = 'reviewed' and p_grade is null then raise exception 'grade_required' using errcode = 'P0001'; end if;
  if p_decision = 'needs_revision' and coalesce(char_length(btrim(p_comment)), 0) = 0 then
    raise exception 'comment_required' using errcode = 'P0001';
  end if;

  insert into public.work_reviews (work_id, reviewer_id, decision, grade, comment, defended_at)
  values (p_work_id, v_uid, p_decision, p_grade, left(p_comment, 5000),
          case when p_defended and p_decision = 'reviewed' then now() end)
  returning * into v_review;
  update public.works set status = p_decision, reviewed_at = now(), last_grade = coalesce(p_grade, last_grade),
    defended_at = coalesce(defended_at, v_review.defended_at)
  where id = p_work_id;

  if v_review.defended_at is not null then
    for r in select distinct u.id from (select v_w.author_id as id
                                        union select tm.user_id from public.team_members tm where tm.team_id = v_w.team_id) u
             where u.id is not null loop
      v_cert := private.issue_certificate('project_defense', r.id, v_w.school_id, v_w.title, v_uid,
                  p_work => v_w.id, p_review => v_review.id, p_grade => p_grade);
      v_codes := v_codes || v_cert.code;
    end loop;
  end if;

  perform private.notify(u.id, case when p_decision = 'reviewed' then 'work.reviewed' else 'work.needs_revision' end,
    jsonb_build_object('work_id', v_w.id, 'title', v_w.title, 'grade', p_grade), '/projects/' || v_w.id)
  from (select v_w.author_id as id union select tm.user_id from public.team_members tm where tm.team_id = v_w.team_id) u;
  perform private.audit('work.review', 'works', v_w.id::text, v_w.school_id,
    jsonb_build_object('decision', p_decision, 'grade', p_grade, 'defended', p_defended));
  return query select p_decision, v_review.id, v_codes;
end $$;

-- N5: visibility (author or team) and signature (author only) can change in any status; content cannot.
create or replace function public.set_work_visibility(p_work_id uuid, p_visibility public.visibility default null,
  p_author_display public.author_display default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_w public.works;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found or not (v_w.author_id = v_uid or exists (select 1 from public.team_members tm
                       where tm.team_id = v_w.team_id and tm.user_id = v_uid)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_author_display is not null and v_w.author_id <> v_uid then raise exception 'only_author_changes_signature' using errcode = '42501'; end if;
  update public.works set visibility = coalesce(p_visibility, visibility), author_display = coalesce(p_author_display, author_display)
  where id = p_work_id;
  perform private.audit('work.visibility', 'works', p_work_id::text, v_w.school_id,
    jsonb_build_object('visibility', p_visibility, 'author_display', p_author_display));
end $$;

create or replace function public.moderate_work(p_work_id uuid, p_hidden boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_w public.works;
begin
  select * into v_w from public.works where id = p_work_id for update;
  if not found then raise exception 'work_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_staff_of(v_w.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.works set is_hidden = p_hidden where id = p_work_id;
  if p_hidden then
    perform private.notify(v_w.author_id, 'work.hidden', jsonb_build_object('work_id', v_w.id, 'title', v_w.title,
      'reason', left(p_reason, 300)), '/projects/' || v_w.id);
  end if;
  perform private.audit(case when p_hidden then 'work.hide' else 'work.unhide' end, 'works', p_work_id::text, v_w.school_id,
    jsonb_build_object('reason', left(p_reason, 300)));
end $$;

-- F3.2 team module --------------------------------------------------------------------------
create or replace function public.apply_to_team(p_team_id uuid, p_team_role_id uuid default null, p_message text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_t public.teams; v_role public.team_roles; v_id uuid;
begin
  if not private.is_student() then raise exception 'only_verified_students' using errcode = '42501'; end if;
  select * into v_t from public.teams where id = p_team_id;
  if not found or v_t.school_id is distinct from private.member_school_id() or v_t.visibility = 'private' then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;
  if not v_t.is_recruiting then raise exception 'team_not_recruiting' using errcode = 'P0001'; end if;
  if exists (select 1 from public.team_members tm where tm.team_id = p_team_id and tm.user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if p_team_role_id is not null then
    select * into v_role from public.team_roles r where r.id = p_team_role_id and r.team_id = p_team_id;
    if not found or not v_role.is_open or v_role.filled_count >= v_role.slots then raise exception 'role_not_open' using errcode = 'P0001'; end if;
  end if;
  select a.id into v_id from public.team_applications a where a.team_id = p_team_id and a.applicant_id = v_uid and a.status = 'pending';
  if v_id is not null then return v_id; end if;                         -- idempotent
  perform private.check_rate_limit('apply_to_team', 20, 3600);
  insert into public.team_applications (team_id, team_role_id, applicant_id, message)
  values (p_team_id, p_team_role_id, v_uid, left(btrim(p_message), 1000))
  returning id into v_id;
  perform private.notify(m.user_id, 'team.application_new',
    jsonb_build_object('team_id', p_team_id, 'team', v_t.name, 'application_id', v_id), '/teams/' || p_team_id)
  from public.team_members m where m.team_id = p_team_id and (m.is_lead or m.user_id = v_t.owner_id);
  return v_id;
end $$;

create or replace function public.withdraw_application(p_application_id uuid)
returns public.application_status language plpgsql security definer set search_path = ''
as $$
declare v_a public.team_applications;
begin
  select * into v_a from public.team_applications where id = p_application_id for update;
  if not found or v_a.applicant_id is distinct from (select auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_a.status <> 'pending' then return v_a.status; end if;
  update public.team_applications set status = 'withdrawn' where id = p_application_id;
  return 'withdrawn';
end $$;

create or replace function public.decide_application(p_application_id uuid, p_accept boolean)
returns public.application_status language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_a public.team_applications;
  v_role public.team_roles;
  v_team public.teams;
  v_status public.application_status;
begin
  select * into v_a from public.team_applications where id = p_application_id for update;
  if not found then raise exception 'application_not_found' using errcode = 'P0002'; end if;
  if v_a.team_id not in (select private.my_led_team_ids()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_a.status <> 'pending' then return v_a.status; end if;            -- idempotent
  select * into v_team from public.teams where id = v_a.team_id;
  if p_accept then
    if v_a.team_role_id is not null then
      select * into v_role from public.team_roles where id = v_a.team_role_id for update;
      if v_role.filled_count >= v_role.slots then raise exception 'role_full' using errcode = 'P0001'; end if;
      update public.team_roles set filled_count = filled_count + 1, is_open = (filled_count + 1 < slots) where id = v_role.id;
    end if;
    insert into public.team_members (team_id, user_id, team_role_id, role_title)   -- hackathon rules: team_members_guard
    values (v_a.team_id, v_a.applicant_id, v_a.team_role_id, v_role.title)
    on conflict (team_id, user_id) do nothing;
    v_status := 'accepted';
  else
    v_status := 'declined';
  end if;
  update public.team_applications set status = v_status, decided_by = v_uid, decided_at = now() where id = v_a.id;
  perform private.notify(v_a.applicant_id, 'team.application_decided',
    jsonb_build_object('team_id', v_a.team_id, 'team', v_team.name, 'status', v_status), '/teams/' || v_a.team_id);
  return v_status;
end $$;

create or replace function public.transfer_team_ownership(p_team_id uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_t public.teams;
begin
  select * into v_t from public.teams where id = p_team_id for update;
  if not found or v_t.owner_id is distinct from (select auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.team_members tm where tm.team_id = p_team_id and tm.user_id = p_new_owner) then
    raise exception 'new_owner_must_be_member' using errcode = 'P0001';
  end if;
  update public.teams set owner_id = p_new_owner where id = p_team_id;
  update public.team_members set is_lead = (user_id = p_new_owner) or (is_lead and user_id <> v_t.owner_id) where team_id = p_team_id;
end $$;

-- F3.3 hackathons ---------------------------------------------------------------------------
create or replace function public.register_hackathon_team(p_hackathon_id uuid, p_team_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_h public.hackathons; v_t public.teams; v_size int; v_id uuid;
begin
  if p_team_id is null or p_team_id not in (select private.my_led_team_ids()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_h from public.hackathons where id = p_hackathon_id for update;   -- serialises max_teams
  if not found then raise exception 'hackathon_not_found' using errcode = 'P0002'; end if;
  select * into v_t from public.teams where id = p_team_id for update;
  select ht.id into v_id from public.hackathon_teams ht where ht.hackathon_id = p_hackathon_id and ht.team_id = p_team_id;
  if v_id is not null then return v_id; end if;                          -- idempotent
  if v_h.status <> 'registration_open'
     or (v_h.registration_opens_at is not null and now() < v_h.registration_opens_at)
     or (v_h.registration_closes_at is not null and now() >= v_h.registration_closes_at) then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  if v_h.visibility <> 'public' and v_h.school_id <> v_t.school_id then raise exception 'hackathon_not_open_to_team' using errcode = 'P0001'; end if;
  if v_t.hackathon_id is not null then raise exception 'team_already_registered' using errcode = 'P0001'; end if;
  select count(*) into v_size from public.team_members tm where tm.team_id = p_team_id;
  if v_size < v_h.min_team_size or v_size > v_h.max_team_size then
    raise exception 'team_size_out_of_range' using errcode = 'P0001', hint = format('%s-%s', v_h.min_team_size, v_h.max_team_size);
  end if;
  if v_h.max_teams is not null and (select count(*) from public.hackathon_teams ht where ht.hackathon_id = p_hackathon_id) >= v_h.max_teams then
    raise exception 'hackathon_full' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.team_members tm join public.hackathon_teams ht on ht.team_id = tm.team_id
             where ht.hackathon_id = p_hackathon_id
               and tm.user_id in (select m.user_id from public.team_members m where m.team_id = p_team_id)) then
    raise exception 'member_in_another_team' using errcode = 'P0001';
  end if;
  insert into public.hackathon_teams (hackathon_id, team_id, registered_by) values (p_hackathon_id, p_team_id, v_uid)
  returning id into v_id;
  update public.teams set hackathon_id = p_hackathon_id where id = p_team_id;
  perform private.notify(tm.user_id, 'hackathon.registered',
    jsonb_build_object('hackathon_id', v_h.id, 'title', v_h.title, 'team', v_t.name), '/hackathons/' || v_h.id)
  from public.team_members tm where tm.team_id = p_team_id;
  return v_id;
end $$;

create or replace function public.submit_hackathon_materials(p_hackathon_id uuid, p_team_id uuid, p_work_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_h public.hackathons;
begin
  if p_team_id is null or p_team_id not in (select private.my_led_team_ids()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_h from public.hackathons where id = p_hackathon_id;
  if not found or v_h.status not in ('registration_open', 'in_progress')
     or (v_h.submission_deadline is not null and now() > v_h.submission_deadline) then
    raise exception 'submission_closed' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.works w where w.id = p_work_id and w.team_id = p_team_id) then
    raise exception 'work_must_belong_to_team' using errcode = 'P0001';
  end if;
  update public.hackathon_teams set submission_work_id = p_work_id, submitted_at = now()
  where hackathon_id = p_hackathon_id and team_id = p_team_id;
  if not found then raise exception 'team_not_registered' using errcode = 'P0001'; end if;
  update public.works set hackathon_id = p_hackathon_id where id = p_work_id;
end $$;

create or replace function public.set_hackathon_status(p_hackathon_id uuid, p_status public.hackathon_status)
returns public.hackathon_status language plpgsql security definer set search_path = ''
as $$
declare v_h public.hackathons;
begin
  select * into v_h from public.hackathons where id = p_hackathon_id for update;
  if not found then raise exception 'hackathon_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_staff_of(v_h.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.hackathons set status = p_status where id = p_hackathon_id;       -- forward-only, trigger-checked
  if p_status = 'registration_open' and v_h.visibility <> 'private' then
    perform private.notify(p.id, 'hackathon.registration_open', jsonb_build_object('hackathon_id', v_h.id, 'title', v_h.title),
      '/hackathons/' || v_h.id)
    from public.profiles p where p.school_id = v_h.school_id and p.role = 'student' and p.school_verified_at is not null;
  end if;
  perform private.audit('hackathon.status', 'hackathons', v_h.id::text, v_h.school_id, jsonb_build_object('from', v_h.status, 'to', p_status));
  return p_status;
end $$;
