-- Δ4 · P4 · works and teams rules (docs/03 §6.7 Δ4; R7; N5, N9, F3.2) + gap fills G1–G3 (prompts/P4 §5.1).
-- Base bodies: works_before_write and team_members_guard (0500), apply_to_team (0900),
-- showcase_works, showcase_work, get_work, global_search (1100).
-- Gap fills G4–G7 (PROGRESS.md › P4 › Decisions) close what the screens only hide; each one narrows access.

-- Δ4.1 · public author label (R7) -------------------------------------------------------------------
alter table public.works
  add column public_author_label text check (char_length(public_author_label) <= 80);
comment on column public.works.public_author_label is
  'Public surfaces (R7): author_label, except the pseudonym when author_display = name and the author is a student below grade 9 or without a grade. Trigger-maintained; never client-writable.';

create or replace function private.public_name_allowed(p_author_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  -- A student's name may appear on public surfaces only from grade 9 (R7, docs/01 §8.4). Unknown grade = no.
  select coalesce((select p.role <> 'student' or p.grade >= 9 from public.profiles p where p.id = p_author_id), false)
$$;

create or replace function private.compute_public_author_label(p_author_id uuid, p_display public.author_display)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when p_display = 'name' and not private.public_name_allowed(p_author_id)
      then private.compute_author_label(p_author_id, 'pseudonym')
    else private.compute_author_label(p_author_id, p_display)
  end
$$;

create or replace function private.works_before_write()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose (as in 0500)
as $$
begin
  new.tags := private.normalize_tags(new.tags);
  if current_user = 'authenticated' and tg_op = 'INSERT' then
    new.author_id := (select auth.uid());
    new.school_id := private.member_school_id();
    if new.school_id is null then raise exception 'not_a_verified_student' using errcode = '42501'; end if;
  end if;
  -- G3 (N5): only the author changes the signature or the team (set_work_visibility applies the same rule).
  if current_user = 'authenticated' and tg_op = 'UPDATE' and old.author_id is distinct from (select auth.uid()) then
    if new.author_display is distinct from old.author_display then
      raise exception 'only_author_changes_signature' using errcode = '42501';
    end if;
    if new.team_id is distinct from old.team_id then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'INSERT' and new.author_display is null then
    new.author_display := coalesce((select pp.author_display_default from public.profile_private pp
                                    where pp.user_id = new.author_id), 'pseudonym');
  end if;
  if tg_op = 'INSERT' or new.author_display is distinct from old.author_display
     or new.author_id is distinct from old.author_id then
    new.author_label := private.compute_author_label(new.author_id, new.author_display);
    new.public_author_label := private.compute_public_author_label(new.author_id, new.author_display);
  end if;
  return new;
end $$;

-- Recompute when the grade, the display name or the pseudonym changes (Δ2 set_student_grade lands here too).
create or replace function private.refresh_work_public_labels()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_user uuid;
begin
  v_user := (to_jsonb(new) ->> tg_argv[0])::uuid;   -- 'id' for profiles, 'user_id' for profile_private
  update public.works w
     set public_author_label = private.compute_public_author_label(w.author_id, w.author_display)
   where w.author_id = v_user
     and w.public_author_label is distinct from private.compute_public_author_label(w.author_id, w.author_display);
  return null;
end $$;

create trigger profiles_refresh_work_labels
  after update of grade, display_name on public.profiles
  for each row when (old.grade is distinct from new.grade or old.display_name is distinct from new.display_name)
  execute function private.refresh_work_public_labels('id');

create trigger profile_private_refresh_work_labels
  after update of pseudonym on public.profile_private
  for each row when (old.pseudonym is distinct from new.pseudonym)
  execute function private.refresh_work_public_labels('user_id');

-- Backfill (a no-op on `supabase db reset`, where the seed runs after the migrations).
update public.works w set public_author_label = private.compute_public_author_label(w.author_id, w.author_display);

-- G4 (US-TEAM-04, P4-S11, P4-S12) · members are fixed once the hackathon has left registration_open: the finish certificates of
-- P7 go to them. Signed-in people only; account deletion and the secret key still work.
create or replace function private.team_frozen(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
                 where ht.team_id = p_team_id and h.status not in ('announced', 'registration_open'))
$$;

-- Δ4.2 + G2 · team size and roles ---------------------------------------------------------------------
create or replace function private.team_members_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_hackathon uuid; v_max smallint; v_size int;
begin
  if tg_op = 'DELETE' then
    -- The owner cannot just leave (transfer first). Skipped while the team or the owner account is being deleted.
    if exists (select 1 from public.teams t where t.id = old.team_id and t.owner_id = old.user_id)
       and exists (select 1 from public.profiles p where p.id = old.user_id) then
      raise exception 'owner_cannot_leave' using errcode = 'P0001';
    end if;
    if (select auth.uid()) is not null and private.team_frozen(old.team_id)                       -- G4
       and exists (select 1 from public.teams t where t.id = old.team_id)
       and exists (select 1 from public.profiles p where p.id = old.user_id) then
      raise exception 'team_frozen' using errcode = 'P0001';
    end if;
    if old.team_role_id is not null then                         -- G2 (US-TEAM-04): the leaver's role opens again
      update public.team_roles r set filled_count = greatest(r.filled_count - 1, 0), is_open = true
      where r.id = old.team_role_id and r.team_id = old.team_id;   -- never a role of another team
    end if;
    return old;
  end if;
  perform 1 from public.teams t where t.id = new.team_id for update;   -- serialise concurrent joins: the count below is exact
  if (select auth.uid()) is not null and private.team_frozen(new.team_id) then                    -- G4
    raise exception 'team_frozen' using errcode = 'P0001';
  end if;
  select ht.hackathon_id, h.max_team_size into v_hackathon, v_max
  from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
  where ht.team_id = new.team_id;
  select count(*) into v_size from public.team_members tm where tm.team_id = new.team_id;
  if v_hackathon is not null then
    if exists (select 1 from public.team_members tm join public.hackathon_teams ht on ht.team_id = tm.team_id
               where ht.hackathon_id = v_hackathon and tm.user_id = new.user_id and tm.team_id <> new.team_id) then
      raise exception 'already_in_another_team_for_hackathon' using errcode = 'P0001';
    end if;
    if v_size >= v_max then raise exception 'team_full' using errcode = 'P0001'; end if;
  elsif v_size >= 8 then                                         -- Δ4.2: a project team has at most 8 people (docs/01 §7.7)
    raise exception 'team_full' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Δ4.3 + G1 · applications ------------------------------------------------------------------------------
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
  if private.team_frozen(p_team_id) then raise exception 'team_frozen' using errcode = 'P0001'; end if;   -- G4
  if exists (select 1 from public.team_members tm where tm.team_id = p_team_id and tm.user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if p_team_role_id is not null then
    select * into v_role from public.team_roles r where r.id = p_team_role_id and r.team_id = p_team_id;
    if not found or not v_role.is_open or v_role.filled_count >= v_role.slots then
      raise exception 'role_not_open' using errcode = 'P0001';
    end if;
  end if;
  select a.id into v_id from public.team_applications a
  where a.team_id = p_team_id and a.applicant_id = v_uid and a.status = 'pending';
  if v_id is not null then return v_id; end if;                  -- idempotent, checked before the cap so a retry never fails
  if (select count(*) from public.team_applications a where a.applicant_id = v_uid and a.status = 'pending') >= 5 then
    raise exception 'too_many_applications' using errcode = 'P0001';   -- Δ4.3 (docs/01 §7.7)
  end if;
  perform private.check_rate_limit('apply_to_team', 20, 3600);
  insert into public.team_applications (team_id, team_role_id, applicant_id, message)
  values (p_team_id, p_team_role_id, v_uid, left(btrim(p_message), 1000))
  returning id into v_id;
  perform private.notify(m.user_id, 'team.application_new',
    jsonb_build_object('team_id', p_team_id, 'team', v_t.name, 'application_id', v_id, 'role', v_role.title),   -- G1
    '/teams/' || p_team_id)
  from public.team_members m where m.team_id = p_team_id and (m.is_lead or m.user_id = v_t.owner_id);
  return v_id;
end $$;

-- Δ4.1 + Δ4.4 · masked reads ---------------------------------------------------------------------------
create or replace function public.showcase_works(p_query text default null, p_type public.work_type default null,
  p_subject text default null, p_tag text default null, p_school_id uuid default null, p_limit int default 24, p_offset int default 0)
returns table (id uuid, type public.work_type, title text, summary text, subject text, tags text[], cover_path text,
               author_display public.author_display, author_label text, school jsonb, reviewed_at timestamptz, defended boolean)
language sql stable security definer set search_path = ''
as $$
  select w.id, w.type, w.title, w.summary, w.subject, w.tags, w.cover_path, w.author_display,
         case when w.author_display = 'anonymous' then null else w.public_author_label end,     -- Δ4: R7
         jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en),
         w.reviewed_at, w.defended_at is not null
  from public.works w join public.schools s on s.id = w.school_id
  where w.status = 'reviewed' and w.visibility = 'public' and not w.is_hidden
    and (p_type is null or w.type = p_type)
    and (p_subject is null or lower(w.subject) = lower(p_subject))
    and (p_tag is null or w.tags @> array[lower(btrim(p_tag))])
    and (p_school_id is null or w.school_id = p_school_id)
    and (coalesce(btrim(p_query), '') = '' or w.search_tsv @@ private.prefix_tsquery(p_query)
         or w.title ilike '%' || private.escape_like(btrim(p_query)) || '%')
  order by w.reviewed_at desc nulls last, w.id
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0)
$$;

create or replace function public.showcase_work(p_work_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary, 'body', w.body, 'subject', w.subject, 'tags', w.tags,
    'links', w.links, 'cover_path', w.cover_path, 'author_display', w.author_display,
    'author_label', case when w.author_display = 'anonymous' then null else w.public_author_label end,
    'school', jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en),
    'reviewed_at', w.reviewed_at, 'defended', w.defended_at is not null,
    'files', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'position', f.pos,
               'file_name', case when w.author_display = 'name' and private.public_name_allowed(w.author_id) then f.file_name end,
               'mime_type', f.mime_type, 'size_bytes', f.size_bytes, 'storage_path', f.storage_path) order by f.pos)
      from (select wf.*, row_number() over (order by wf.sort_order, wf.created_at, wf.id) as pos
            from public.work_files wf where wf.work_id = w.id) f), '[]'::jsonb))
  from public.works w join public.schools s on s.id = w.school_id
  where w.id = p_work_id and w.status = 'reviewed' and w.visibility = 'public' and not w.is_hidden
$$;

create or replace function public.get_work(p_work_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  w public.works;
  v_team boolean;
  v_staff boolean;
  v_priv boolean;
  v_member boolean;   -- Δ4: verified member of the work's school (schoolmate or own-school staff)
  v_names boolean;    -- Δ4: may this viewer see original file names?
begin
  if not private.can_view_work(p_work_id) then return null; end if;
  select * into w from public.works where id = p_work_id;
  v_team := v_uid is not null and (w.author_id = v_uid or coalesce(w.team_id in (select private.my_team_ids()), false));   -- G7
  v_staff := private.is_admin() or (w.status <> 'draft' and private.is_staff_of(w.school_id));
  v_priv := v_team or v_staff or exists (select 1 from private.committee_visible_student_ids() s where s = w.author_id);
  v_member := coalesce(w.school_id = private.member_school_id(), false);
  v_names := v_priv or (w.author_display = 'name' and (v_member or private.public_name_allowed(w.author_id)));
  return jsonb_build_object(
    'id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary, 'body', w.body, 'subject', w.subject, 'tags', w.tags,
    'links', w.links, 'cover_path', w.cover_path, 'status', w.status, 'visibility', w.visibility, 'author_display', w.author_display,
    'author_label', case when v_priv then (select p.display_name from public.profiles p where p.id = w.author_id)
                         when w.author_display = 'anonymous' then null
                         when v_member then w.author_label
                         else w.public_author_label end,                          -- Δ4: outsiders read it as a public work
    'author_id', case when v_priv or (v_member and w.author_display = 'name') then w.author_id end,
    'team_id', case when v_priv or (v_member and w.author_display = 'name') then w.team_id end,
    'is_mine', v_team, 'can_edit', private.can_edit_work(w.id),
    'reviewed_at', w.reviewed_at, 'defended', w.defended_at is not null,
    'last_grade', case when v_priv then w.last_grade end,
    'reviews', case when v_team or v_staff then coalesce((
        select jsonb_agg(jsonb_build_object('decision', r.decision, 'grade', r.grade, 'comment', r.comment,
               'defended_at', r.defended_at, 'created_at', r.created_at,
               'reviewer', (select p.display_name from public.profiles p where p.id = r.reviewer_id)) order by r.created_at desc)
        from public.work_reviews r where r.work_id = w.id), '[]'::jsonb) end,
    'files', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'position', f.pos,
               'file_name', case when v_names then f.file_name end,
               'mime_type', f.mime_type, 'size_bytes', f.size_bytes, 'storage_path', f.storage_path) order by f.pos)
      from (select wf.*, row_number() over (order by wf.sort_order, wf.created_at, wf.id) as pos
            from public.work_files wf where wf.work_id = w.id) f), '[]'::jsonb));
end $$;

-- global_search: the 1100 body; only the author label of the 'works' section differs (guests and viewers outside the school
-- get the public label).
create or replace function public.global_search(p_query text, p_sections text[] default null, p_limit int default 10)
returns table (section text, id uuid, title text, subtitle text, url text, rank real)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_q text := left(btrim(coalesce(p_query, '')), 100);
  v_tsq tsquery;
  v_like text;
  v_member uuid := private.member_school_id();
  v_staff uuid := private.staff_school_id();
  v_admin boolean := private.is_admin();
  v_committee boolean := private.is_committee();
  v_limit int := least(greatest(coalesce(p_limit, 10), 1), 30);
  v_sections text[] := coalesce(p_sections, array['initiatives', 'works', 'hackathons', 'teams', 'profiles']);
begin
  if char_length(v_q) < 2 then return; end if;
  v_tsq := private.prefix_tsquery(v_q);
  v_like := '%' || private.escape_like(v_q) || '%';

  if 'initiatives' = any (v_sections) then
    return query
    select 'initiatives'::text, i.id, i.title, coalesce(i.summary, ''),
           case when v_uid is null then '/explore/initiatives/' else '/volunteer/' end || i.id::text,
           (coalesce(ts_rank(i.search_tsv, v_tsq), 0) + case when i.title ilike v_like then 0.5 else 0 end)::real
    from public.initiatives i
    where (i.search_tsv @@ v_tsq or i.title ilike v_like)
      and ((i.status in ('published', 'completed') and i.visibility = 'public')
        or (i.school_id = v_member and i.status in ('published', 'completed') and i.visibility in ('school', 'public'))
        or i.school_id = v_staff or v_admin)
    order by 6 desc limit v_limit;
  end if;

  if 'works' = any (v_sections) then
    return query
    select 'works'::text, w.id, w.title,
           coalesce(case when w.author_display = 'anonymous' then null
                         when v_admin or w.school_id = v_member or w.school_id = v_staff
                              or (v_uid is not null and (w.author_id = v_uid or w.team_id in (select private.my_team_ids())))
                           then w.author_label
                         else w.public_author_label end, ''),
           case when v_uid is null then '/explore/works/' else '/projects/' end || w.id::text,
           (coalesce(ts_rank(w.search_tsv, v_tsq), 0) + case when w.title ilike v_like then 0.5 else 0 end)::real
    from public.works w
    where (w.search_tsv @@ v_tsq or w.title ilike v_like)
      and ((w.status = 'reviewed' and not w.is_hidden and w.visibility = 'public')
        or (w.status = 'reviewed' and not w.is_hidden and w.visibility = 'school' and w.school_id = v_member)
        or (w.status <> 'draft' and w.school_id = v_staff)
        or (v_uid is not null and (w.author_id = v_uid or w.team_id in (select private.my_team_ids())))
        or v_admin)
    order by 6 desc limit v_limit;
  end if;

  if 'hackathons' = any (v_sections) then
    return query
    select 'hackathons'::text, h.id, h.title, coalesce(h.summary, ''),
           case when v_uid is null then '/explore' else '/hackathons/' || h.id::text end,
           (coalesce(ts_rank(h.search_tsv, v_tsq), 0) + case when h.title ilike v_like then 0.5 else 0 end)::real
    from public.hackathons h
    where (h.search_tsv @@ v_tsq or h.title ilike v_like)
      and (h.visibility = 'public' or (h.school_id = v_member and h.visibility = 'school') or h.school_id = v_staff or v_admin)
    order by 6 desc limit v_limit;
  end if;

  if 'teams' = any (v_sections) and (v_member is not null or v_admin) then
    return query
    select 'teams'::text, t.id, t.name, coalesce(left(t.description, 120), ''), '/teams/' || t.id::text,
           (coalesce(ts_rank(t.search_tsv, v_tsq), 0) + case when t.name ilike v_like then 0.5 else 0 end)::real
    from public.teams t
    where (t.search_tsv @@ v_tsq or t.name ilike v_like)
      and ((t.school_id = v_member and t.visibility in ('school', 'public')) or t.id in (select private.my_team_ids())
        or t.school_id = v_staff or v_admin)
    order by 6 desc limit v_limit;
  end if;

  if 'profiles' = any (v_sections) and v_uid is not null then   -- never for guests (N6)
    return query
    select 'profiles'::text, p.id, p.display_name,
           case when p.role = 'student' then coalesce(p.grade::text || ' · ', '') || private.text_array_to_text(p.skills[1:3])
                else coalesce(p.staff_title, '') end,
           case when v_committee then '/committee/students/' || p.id::text end,
           (coalesce(ts_rank(p.search_tsv, v_tsq), 0) + case when p.display_name ilike v_like then 0.5 else 0 end)::real
    from public.profiles p
    where (p.search_tsv @@ v_tsq or p.display_name ilike v_like)
      and (p.school_id = v_staff
        or (p.school_id = v_member and ((p.role = 'student' and p.school_verified_at is not null)
                                     or (p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified')))
        or (v_committee and p.role = 'student' and p.committee_visible and p.school_verified_at is not null)
        or v_admin)
    order by 6 desc limit v_limit;
  end if;
end $$;

-- G4 · a running hackathon also keeps its teams
drop policy teams_delete on public.teams;
create policy teams_delete on public.teams for delete to authenticated using (
  (owner_id = (select auth.uid()) and not private.team_frozen(id)) or (select private.is_admin()));

-- G5 (P4-S15) · «После этого их нельзя изменить»: final hackathon materials cannot be withdrawn, edited and hidden from the
-- organiser again. A teacher can still send them back (review_work).
create or replace function public.withdraw_work(p_work_id uuid)
returns public.work_status language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_w public.works;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found or not (v_w.author_id = v_uid or coalesce(v_w.team_id in (select private.my_team_ids()), false)) then   -- G7
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_w.status <> 'submitted' or exists (select 1 from public.hackathon_teams ht where ht.submission_work_id = p_work_id) then
    raise exception 'not_withdrawable' using errcode = 'P0001';
  end if;
  update public.works set status = 'draft' where id = p_work_id;
  return 'draft';
end $$;

-- G6 (N5) · schoolmates may read which teams take part, not which work a team handed in: that pair names the people behind an
-- anonymous or pseudonymous work. The team, the organising school and the admin read it through the function. A new column of
-- `hackathon_teams` that the app reads needs its own `grant select (…)` from here on.
revoke select on public.hackathon_teams from authenticated;
grant select (id, hackathon_id, team_id, registered_at, submitted_at, rank, created_at, updated_at)
  on public.hackathon_teams to authenticated;
create function public.hackathon_submissions(p_hackathon_id uuid)
returns table (team_id uuid, work_id uuid)
language sql stable security definer set search_path = '' as $$
  select ht.team_id, ht.submission_work_id
  from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
  where ht.hackathon_id = p_hackathon_id and ht.submission_work_id is not null
    and (ht.team_id in (select private.my_team_ids())
         or h.school_id = (select private.staff_school_id())
         or (select private.is_admin()))
$$;
revoke execute on function public.hackathon_submissions(uuid) from public, anon;
grant execute on function public.hackathon_submissions(uuid) to authenticated, service_role;

-- G7 (N8, N9) · «Не наш ученик» ends the access to the team as well: the account keeps its own works, not the unpublished ones
-- of its former teammates, and cannot be accepted any more. Verifying the student again brings the teams back.
create or replace function private.my_team_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select tm.team_id from public.team_members tm join public.teams t on t.id = tm.team_id
  where tm.user_id = (select auth.uid()) and t.school_id = (select private.member_school_id())
$$;
create or replace function private.my_led_team_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select t.id from public.teams t
  where t.school_id = (select private.member_school_id())
    and (t.owner_id = (select auth.uid())
         or exists (select 1 from public.team_members tm where tm.team_id = t.id and tm.user_id = (select auth.uid()) and tm.is_lead))
$$;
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
  if v_uid is not null and (w.author_id = v_uid or w.team_id in (select private.my_team_ids())) then return true; end if;   -- G7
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
        or w.team_id in (select private.my_team_ids())))                                                          -- G7
$$;
create or replace function public.set_work_visibility(p_work_id uuid, p_visibility public.visibility default null,
  p_author_display public.author_display default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_w public.works;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found or not (v_w.author_id = v_uid or coalesce(v_w.team_id in (select private.my_team_ids()), false)) then   -- G7
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_author_display is not null and v_w.author_id <> v_uid then raise exception 'only_author_changes_signature' using errcode = '42501'; end if;
  update public.works set visibility = coalesce(p_visibility, visibility), author_display = coalesce(p_author_display, author_display)
  where id = p_work_id;
  perform private.audit('work.visibility', 'works', p_work_id::text, v_w.school_id,
    jsonb_build_object('visibility', p_visibility, 'author_display', p_author_display));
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
    if not exists (select 1 from public.profiles p where p.id = v_a.applicant_id and p.role = 'student'          -- G7
                   and p.school_id = v_team.school_id and p.onboarded_at is not null and p.school_verified_at is not null) then
      raise exception 'application_not_found' using errcode = 'P0002';
    end if;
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

-- Grants (create or replace keeps ACLs; these restate them; new private functions follow the 1300 pattern) --------
revoke execute on function private.refresh_work_public_labels() from public, anon, authenticated;
grant execute on function private.refresh_work_public_labels() to service_role;   -- docs/03 §7.5
grant execute on function private.team_frozen(uuid) to authenticated, service_role;                          -- used inside teams_delete
grant execute on function private.public_name_allowed(uuid),
  private.compute_public_author_label(uuid, public.author_display) to anon, authenticated, service_role;   -- called by the INVOKER trigger, also on secret-key writes
grant execute on function public.showcase_works(text, public.work_type, text, text, uuid, int, int),
  public.showcase_work(uuid), public.global_search(text, text[], int) to anon, authenticated;
grant execute on function public.get_work(uuid), public.apply_to_team(uuid, uuid, text) to authenticated;
