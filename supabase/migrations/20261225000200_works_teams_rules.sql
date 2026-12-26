-- Δ4 · P4 · works and teams rules (docs/03 §6.7 Δ4; R7; N5, N9, F3.2) + gap fills G1–G3 (prompts/P4 §5.1).
-- Base bodies: works_before_write and team_members_guard (0500), apply_to_team (0900),
-- showcase_works, showcase_work, get_work, global_search (1100).
-- Gap fills G4–G20 (PROGRESS.md › P4 › Decisions): G4–G7 close what the screens only hide, G8–G20 what two independent reviews
-- found. Each one narrows access, except G9, which gives an author the own work back.

-- Δ4.1 · public author label (R7) -------------------------------------------------------------------
alter table public.works
  add column public_author_label text check (char_length(public_author_label) <= 80);
comment on column public.works.public_author_label is
  'Public surfaces (R7): author_label, except null when author_display = name and the author is a student below grade 9 or without a grade (G8). Trigger-maintained; never client-writable.';

create or replace function private.public_name_allowed(p_author_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  -- A student's name may appear on public surfaces only from grade 9 (R7, docs/01 §8.4). Unknown grade = no.
  select coalesce((select p.role <> 'student' or p.grade >= 9 from public.profiles p where p.id = p_author_id), false)
$$;

create or replace function private.compute_public_author_label(p_author_id uuid, p_display public.author_display)
returns text language sql stable security definer set search_path = ''
as $$
  -- G8 (N5, N9): no label, «Автор скрыт», where R7 has the pseudonym. Schoolmates read the same work with the name, so the
  -- pseudonym next to it would tell them who wrote everything else that is signed with it (docs/01 §3.4 no. 4, §8.2).
  select case when p_display <> 'name' or private.public_name_allowed(p_author_id)
              then private.compute_author_label(p_author_id, p_display) end
$$;

-- G19 (N5, N9; docs/01 §7.5, §8.4) · a file name is typed by hand and often holds a surname and a class. Readers outside the school
-- get it only when no name in question has to stay hidden: not the author's, not a teammate's, not the one of whoever uploaded a
-- file. An uploader whose account is gone counts as a no, or a child's file name would come back with the deletion.
create or replace function private.public_file_names_allowed(p_work_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select w.author_display = 'name' and private.public_name_allowed(w.author_id)
       and not exists (select 1 from public.team_members tm
                       where tm.team_id = w.team_id and not private.public_name_allowed(tm.user_id))
       and not exists (select 1 from public.work_files f
                       where f.work_id = w.id and not private.public_name_allowed(f.uploaded_by))
    from public.works w where w.id = p_work_id), false)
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
  if current_user = 'authenticated' and tg_op = 'UPDATE' then
    if old.author_id is distinct from (select auth.uid()) and new.author_display is distinct from old.author_display then
      raise exception 'only_author_changes_signature' using errcode = '42501';
    end if;
    if new.team_id is distinct from old.team_id
       and (old.author_id is distinct from (select auth.uid())
            or new.team_id is not null and new.team_id not in (select private.my_team_ids())) then   -- G9: only a change is checked
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if (new.team_id, new.hackathon_id) is distinct from (old.team_id, old.hackathon_id) and private.is_needed_by_team(old.id) then
      raise exception 'forbidden' using errcode = '42501';       -- G13: neither deleted nor taken out of the team
    end if;
  end if;
  if tg_op = 'INSERT' and new.author_display is null then
    new.author_display := coalesce((select pp.author_display_default from public.profile_private pp
                                    where pp.user_id = new.author_id), 'pseudonym');
  end if;
  if tg_op = 'INSERT' or new.author_display is distinct from old.author_display
     or new.author_id is distinct from old.author_id
     or new.status is distinct from old.status then              -- G15: the grade may have changed while the row was being made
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
  -- G15: a signature that is being changed right now was computed with the old grade; wait for it, then compute again
  perform 1 from public.works w where w.author_id = v_user order by w.id for no key update;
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

-- G11 (N8, N9) · the members whom the school still confirms as its students. A removed account keeps its row, because verifying it
-- again brings the team back (G7), but it does not count, hears nothing and leads nothing.
create or replace function private.confirmed_team_members(p_team_id uuid)
returns table (user_id uuid, is_lead boolean, joined_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select tm.user_id, tm.is_lead, tm.joined_at
  from public.team_members tm join public.teams t on t.id = tm.team_id join public.profiles p on p.id = tm.user_id
  where tm.team_id = p_team_id and p.role = 'student' and p.school_id = t.school_id and p.school_verified_at is not null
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
  -- G15: one join at a time per hackathon, so nobody ends up in two of its teams. The hackathon before the team, as in
  -- register_hackathon_team; asked again below for a team that was registered in between.
  perform 1 from public.hackathons h where h.id = (select t.hackathon_id from public.teams t where t.id = new.team_id) for no key update;
  perform 1 from public.teams t where t.id = new.team_id for update;   -- serialise concurrent joins: the count below is exact
  if (select auth.uid()) is not null and private.team_frozen(new.team_id) then                    -- G4
    raise exception 'team_frozen' using errcode = 'P0001';
  end if;
  select ht.hackathon_id, h.max_team_size into v_hackathon, v_max
  from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
  where ht.team_id = new.team_id for no key update of h;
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
  if (exists (select 1 from public.team_roles r where r.team_id = p_team_id)
      and not exists (select 1 from public.team_roles r where r.team_id = p_team_id and r.is_open and r.filled_count < r.slots))
     or (select count(*) from public.team_members tm where tm.team_id = p_team_id) >= coalesce((
       select h.max_team_size from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
       where ht.team_id = p_team_id), 8) then
    raise exception 'team_not_recruiting' using errcode = 'P0001';     -- G17: nobody could be accepted, with or without a role
  end if;
  perform private.check_rate_limit('apply_to_team', 20, 3600);
  insert into public.team_applications (team_id, team_role_id, applicant_id, message)
  values (p_team_id, p_team_role_id, v_uid, left(btrim(p_message), 1000))
  returning id into v_id;
  perform private.notify(m.user_id, 'team.application_new',
    jsonb_build_object('team_id', p_team_id, 'team', v_t.name, 'application_id', v_id, 'role', v_role.title),   -- G1
    '/teams/' || p_team_id)
  from private.confirmed_team_members(p_team_id) m where m.is_lead or m.user_id = v_t.owner_id;   -- G11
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
               'file_name', case when private.public_file_names_allowed(w.id) then f.file_name end,                       -- G19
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
  v_names := v_priv or (w.author_display = 'name' and v_member) or private.public_file_names_allowed(w.id);                -- G19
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

-- G4 · a running hackathon also keeps its teams; G12 · a removed lead no longer decides about them
drop policy teams_delete on public.teams;
create policy teams_delete on public.teams for delete to authenticated using (
  (owner_id = (select auth.uid()) and id in (select private.my_led_team_ids()) and not private.team_frozen(id))
  or (select private.is_admin()));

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
-- anonymous or pseudonymous work. Nor when it did: set beside the times of the files, the time names the pair as well. The team, the
-- organising school and the admin read both through the function; `work_id` is null when the work is gone, the hand-in still counts.
-- A new column of `hackathon_teams` that the app reads needs its own `grant select (…)` from here on.
revoke select on public.hackathon_teams from authenticated;
grant select (id, hackathon_id, team_id, registered_at, rank, created_at) on public.hackathon_teams to authenticated;
create function public.hackathon_submissions(p_hackathon_id uuid)
returns table (team_id uuid, work_id uuid, submitted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select ht.team_id, ht.submission_work_id, ht.submitted_at
  from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
  where ht.hackathon_id = p_hackathon_id and ht.submitted_at is not null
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
-- G9 · the final materials of a registered team belong to the team: their author is only whoever opened the sheet first
create or replace function private.is_team_material(p_team_id uuid, p_hackathon_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.hackathon_teams ht where ht.team_id = p_team_id and ht.hackathon_id = p_hackathon_id)
$$;
create or replace function private.can_edit_work(p_work_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.works w
    where w.id = p_work_id and w.status in ('draft', 'needs_revision')
      and (w.team_id in (select private.my_team_ids())                                                            -- G7
        or (w.author_id = (select auth.uid()) and not private.is_team_material(w.team_id, w.hackathon_id))))      -- G9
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

-- G9 (docs/01 §3.3 CAP-C1, §7.6) · own works stay usable after leaving a team: the old check asked every save of the author for a
-- membership in the team of the work. Moving a work into a team is checked in works_before_write, where the old row is known.
drop policy works_update on public.works;
create policy works_update on public.works for update to authenticated
  using ((team_id in (select private.my_team_ids())
          or (author_id = (select auth.uid()) and not private.is_team_material(team_id, hackathon_id)))
         and status in ('draft', 'needs_revision'))
  with check ((author_id = (select auth.uid()) or team_id in (select private.my_team_ids()))
         and status in ('draft', 'needs_revision'));

-- G10 (US-WORK-05, docs/01 §4, §7.6) · whom the student chooses this time gets the work, or the school pool when nobody is chosen;
-- a teacher who has left no longer keeps it. Only a student whom the school confirms asks its teachers for a review.
create or replace function public.submit_work(p_work_id uuid, p_reviewer_id uuid default null)
returns public.work_status language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_w public.works; v_reviewer uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found or not private.can_edit_work(p_work_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not private.is_student() then raise exception 'not_a_verified_student' using errcode = '42501'; end if;               -- G10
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
    reviewer_id = v_reviewer                                                                                               -- G10
  where id = p_work_id;
  -- Notify the chosen reviewer; otherwise the school admins (завучи) who triage the queue.
  perform private.notify(p.id, 'work.submitted', jsonb_build_object('work_id', v_w.id, 'title', v_w.title, 'type', v_w.type),
    '/teacher/reviews/' || v_w.id)
  from public.profiles p
  where p.id = v_reviewer
     or (v_reviewer is null and p.school_id = v_w.school_id and p.role = 'school_admin' and p.teacher_status = 'verified');
  return 'submitted';
end $$;

-- G11 · register_hackathon_team counts and tells the confirmed members only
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
  select count(*) into v_size from private.confirmed_team_members(p_team_id);                                              -- G11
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
  perform private.notify(m.user_id, 'hackathon.registered',
    jsonb_build_object('hackathon_id', v_h.id, 'title', v_h.title, 'team', v_t.name), '/hackathons/' || v_h.id)
  from private.confirmed_team_members(p_team_id) m;                                                                        -- G11
  return v_id;
end $$;

-- G12 (G7, docs/01 §7.7) · a team never depends on a lead whom the school has removed. The lead goes to a member the school still
-- confirms (another lead first, then whoever joined first), as when an account is deleted. Confirmed again, the former lead is a
-- member. Without such a member the team keeps its owner and stops looking for people.
create or replace function private.hand_over_teams()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare r record; v_next uuid;
begin
  for r in select t.id from public.teams t where t.owner_id = new.id order by t.id for update loop
    select m.user_id into v_next from private.confirmed_team_members(r.id) m
    where m.user_id <> new.id order by m.is_lead desc, m.joined_at, m.user_id limit 1;
    if v_next is null then
      update public.teams set is_recruiting = false where id = r.id and is_recruiting;
    else
      update public.teams set owner_id = v_next where id = r.id;
      update public.team_members tm set is_lead = tm.user_id = v_next or (tm.is_lead and tm.user_id <> new.id) where tm.team_id = r.id;
    end if;
  end loop;
  return null;
end $$;
create trigger profiles_hand_over_teams after update on public.profiles
  for each row when (old.school_verified_at is not null and (new.school_verified_at is null
    or new.school_id is distinct from old.school_id or new.role is distinct from old.role))
  execute function private.hand_over_teams();

create or replace function public.transfer_team_ownership(p_team_id uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_t public.teams;
begin
  select * into v_t from public.teams where id = p_team_id for update;
  if not found or v_t.owner_id is distinct from (select auth.uid())
     or v_t.id not in (select private.my_led_team_ids()) then                                                              -- G12
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- G12: a member whom the school confirms. The locks wait for somebody who is just leaving or being removed.
  perform 1 from public.team_members tm join public.profiles p on p.id = tm.user_id
  where tm.team_id = p_team_id and tm.user_id = p_new_owner
    and p.role = 'student' and p.school_id = v_t.school_id and p.school_verified_at is not null
  for update of tm for share of p;
  if not found then raise exception 'new_owner_must_be_member' using errcode = 'P0001'; end if;
  update public.teams set owner_id = p_new_owner where id = p_team_id;
  update public.team_members set is_lead = (user_id = p_new_owner) or (is_lead and user_id <> v_t.owner_id) where team_id = p_team_id;
end $$;

-- G13 (P4-S15, CAP-C14, docs/01 §7.8) · handed in means sent, locked and final: a draft could still be written after the deadline
-- under a time from before it, and a second call replaced the first work. The same work again is a repeated tap.
create or replace function public.submit_hackathon_materials(p_hackathon_id uuid, p_team_id uuid, p_work_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_h public.hackathons; v_place public.hackathon_teams; v_status public.work_status;
begin
  if p_team_id is null or p_team_id not in (select private.my_led_team_ids()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_h from public.hackathons where id = p_hackathon_id;
  select * into v_place from public.hackathon_teams where hackathon_id = p_hackathon_id and team_id = p_team_id for update;
  if v_place.submitted_at is not null and v_place.submission_work_id = p_work_id then return; end if;                      -- G13
  if v_h.id is null or v_h.status not in ('registration_open', 'in_progress') or v_place.submitted_at is not null
     or (v_h.submission_deadline is not null and now() > v_h.submission_deadline) then
    raise exception 'submission_closed' using errcode = 'P0001';
  end if;
  select w.status into v_status from public.works w where w.id = p_work_id and w.team_id = p_team_id for update;
  if not found then raise exception 'work_must_belong_to_team' using errcode = 'P0001'; end if;
  if v_place.id is null then raise exception 'team_not_registered' using errcode = 'P0001'; end if;
  if v_status not in ('submitted', 'reviewed') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;  -- G13
  update public.hackathon_teams set submission_work_id = p_work_id, submitted_at = now() where id = v_place.id;
  update public.works set hackathon_id = p_hackathon_id where id = p_work_id;
end $$;

-- G13 · nor does one member delete what the team has handed in, or the draft everybody is filling while materials are taken
-- (the earliest one: that is the one the sheet opens). works_before_write asks the same before a work changes its team.
create or replace function private.is_needed_by_team(p_work_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.hackathon_teams ht where ht.submission_work_id = p_work_id)
      or exists (select 1 from public.works w
                 join public.hackathon_teams ht on ht.team_id = w.team_id and ht.hackathon_id = w.hackathon_id
                 join public.hackathons h on h.id = ht.hackathon_id
                 where w.id = p_work_id and h.status = 'in_progress' and now() <= coalesce(h.submission_deadline, h.ends_at)
                   and not exists (select 1 from public.works e where e.team_id = w.team_id and e.hackathon_id = w.hackathon_id
                                   and (e.created_at, e.id) < (w.created_at, w.id)))
$$;
-- A trigger and not a policy: a policy would still answer from before a hand-in that the DELETE has just waited for.
create or replace function private.works_before_delete()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose: a cascade runs as the owner of the table
as $$
begin
  if current_user = 'authenticated' and private.is_needed_by_team(old.id) and not private.is_admin() then return null; end if;
  return old;
end $$;
create trigger works_before_delete before delete on public.works
  for each row execute function private.works_before_delete();

-- G14 (N5, N6, N9; docs/01 §3.4 no. 6) · files in Storage. (a) Who cannot edit a work reads the files it names, not everything in
-- its folder: a cut-off upload or a failed removal leaves an object behind. (b) No signed upload links: Storage asks the policy when
-- the link is made and not when it is used, so a link from the draft replaced files for two hours, also after the mark.
create or replace function private.can_read_work_object(p_name text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare v_work uuid := private.try_uuid((storage.foldername(p_name))[1]);
begin
  return private.can_view_work(v_work)
     and (private.can_edit_work(v_work)
       or exists (select 1 from public.work_files f where f.work_id = v_work and f.storage_path = p_name)
       or exists (select 1 from public.works w where w.id = v_work and w.cover_path = p_name));
end $$;
drop policy work_files_read on storage.objects;
create policy work_files_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'work-files' and private.can_read_work_object(name));
drop policy work_files_insert on storage.objects;
create policy work_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'work-files' and private.can_edit_work(private.try_uuid((storage.foldername(name))[1]))
  and not storage.allow_only_operation('object.sign_upload_url'));
drop policy work_files_update on storage.objects;
create policy work_files_update on storage.objects for update to authenticated
  using (bucket_id = 'work-files' and private.can_edit_work(private.try_uuid((storage.foldername(name))[1]))
         and not storage.allow_only_operation('object.sign_upload_url'))
  with check (bucket_id = 'work-files' and private.can_edit_work(private.try_uuid((storage.foldername(name))[1]))
         and not storage.allow_only_operation('object.sign_upload_url'));

-- G15 (N4) · files are counted one after the other, and never against a work that is being sent at the same moment
create or replace function private.lock_work(p_work_id uuid)
returns public.work_status language sql volatile security definer set search_path = ''
as $$ select w.status from public.works w where w.id = p_work_id for no key update $$;
create or replace function private.work_files_before_insert()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
declare u record; v_status public.work_status;
begin
  if current_user = 'authenticated' then new.uploaded_by := (select auth.uid()); end if;
  v_status := private.lock_work(new.work_id);                                                                              -- G15
  if current_user = 'authenticated' and v_status not in ('draft', 'needs_revision') then
    raise exception 'forbidden' using errcode = '42501';         -- sent while this file was on its way
  end if;
  select * into u from private.work_file_usage(new.work_id, new.uploaded_by);
  if u.files_on_work >= 20 then raise exception 'too_many_files' using errcode = 'P0001'; end if;
  if new.uploaded_by is not null and u.bytes_by_uploader + new.size_bytes > 104857600 then
    raise exception 'storage_quota_exceeded' using errcode = 'P0001', hint = '100 MB per student';
  end if;
  return new;
end $$;
create or replace function private.work_files_before_delete()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose: a cascade runs as the owner of the table
as $$
begin
  if current_user = 'authenticated' and private.lock_work(old.work_id) not in ('draft', 'needs_revision')
     and not private.is_admin() then
    return null;                                                 -- the file stays, as for anybody who may not edit the work
  end if;
  return old;
end $$;
create trigger work_files_before_delete before delete on public.work_files
  for each row execute function private.work_files_before_delete();

-- G16 (N5, docs/01 §3.4 no. 4, §7.5, §7.7) · an account goes: its team works pass to the lead, never with a name the lead has not
-- chosen, and the team passes to a member whom the school still confirms. A work that others may have read with the name becomes
-- «Автор скрыт»: the lead's pseudonym on it would tell them who wrote everything else that is signed with it.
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
    where tm.team_id = r.id and tm.user_id <> p_user_id
    order by exists (select 1 from private.confirmed_team_members(r.id) m where m.user_id = tm.user_id) desc,              -- G16
             tm.is_lead desc, tm.joined_at limit 1;
    if v_new_owner is null then
      delete from public.teams where id = r.id;
    else
      update public.teams set owner_id = v_new_owner where id = r.id;
      update public.team_members set is_lead = true where team_id = r.id and user_id = v_new_owner;
    end if;
  end loop;
  -- 3. Team works stay with the team (author becomes the team owner); solo works go with the account.
  update public.works w set author_id = t.owner_id,
    author_display = case when w.author_display <> 'name' then w.author_display                                            -- G16
                          when w.reviewed_at is null then 'pseudonym' else 'anonymous' end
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

-- G18 (CAP-M1, US-MOD-01, docs/01 §7.9; R28) · «Тот, на кого пожаловались, не узнает, от кого жалоба»: until now every verified
-- teacher of the school read who reported and what they wrote, the reported one included, and could close the report. P4 ships the
-- first button that writes reports, so the two policies that Δ5 item 4 plans for P5 stand here already, word for word.
drop policy reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated using (
  reporter_id = (select auth.uid())
  or school_id = (select private.school_admin_school_id())
  or (select private.is_admin()));

drop policy reports_update on public.reports;
create policy reports_update on public.reports for update to authenticated
  using (school_id = (select private.school_admin_school_id()) or (select private.is_admin()))
  with check (school_id = (select private.school_admin_school_id()) or (select private.is_admin()));

-- G20 (N8, N9) · somebody whom the school has removed keeps the place in the team (G11), and got the mark and the certificate of
-- the team's work until now. The author hears of the decision in any case. Body of 0900, with the people chosen once.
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
  v_confirmed uuid[];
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

  select coalesce(array_agg(p.id), '{}') into v_confirmed from public.profiles p                                          -- G20
  where p.school_id = v_w.school_id and p.school_verified_at is not null
    and (p.id = v_w.author_id or p.id in (select tm.user_id from public.team_members tm where tm.team_id = v_w.team_id));

  if v_review.defended_at is not null then
    for r in select u.id from unnest(v_confirmed) u (id) loop                                                              -- G20
      v_cert := private.issue_certificate('project_defense', r.id, v_w.school_id, v_w.title, v_uid,
                  p_work => v_w.id, p_review => v_review.id, p_grade => p_grade);
      v_codes := v_codes || v_cert.code;
    end loop;
  end if;

  perform private.notify(u.id, case when p_decision = 'reviewed' then 'work.reviewed' else 'work.needs_revision' end,
    jsonb_build_object('work_id', v_w.id, 'title', v_w.title, 'grade', p_grade), '/projects/' || v_w.id)
  from (select v_w.author_id as id union select unnest(v_confirmed)) u;                                                    -- G20
  perform private.audit('work.review', 'works', v_w.id::text, v_w.school_id,
    jsonb_build_object('decision', p_decision, 'grade', p_grade, 'defended', p_defended));
  return query select p_decision, v_review.id, v_codes;
end $$;

-- Grants (create or replace keeps ACLs; these restate them; new private functions follow the 1300 pattern) --------
revoke execute on function private.refresh_work_public_labels() from public, anon, authenticated;
grant execute on function private.refresh_work_public_labels() to service_role;   -- docs/03 §7.5
grant execute on function private.team_frozen(uuid) to authenticated, service_role;                          -- used inside teams_delete
revoke execute on function private.hand_over_teams() from public, anon, authenticated;
grant execute on function private.hand_over_teams() to service_role;
revoke execute on function private.confirmed_team_members(uuid), private.public_file_names_allowed(uuid)    -- used by definer
  from public, anon, authenticated;                                                                          -- functions only
grant execute on function private.confirmed_team_members(uuid), private.public_file_names_allowed(uuid) to service_role;
grant execute on function private.is_team_material(uuid, uuid), private.is_needed_by_team(uuid),             -- used inside works_update and
  private.lock_work(uuid) to authenticated, service_role;                                                    -- the triggers of works and work_files
grant execute on function private.can_read_work_object(text) to anon, authenticated, service_role;           -- used inside work_files_read
grant execute on function private.public_name_allowed(uuid),
  private.compute_public_author_label(uuid, public.author_display) to anon, authenticated, service_role;   -- called by the INVOKER trigger, also on secret-key writes
grant execute on function public.showcase_works(text, public.work_type, text, text, uuid, int, int),
  public.showcase_work(uuid), public.global_search(text, text[], int) to anon, authenticated;
grant execute on function public.get_work(uuid), public.apply_to_team(uuid, uuid, text) to authenticated;
