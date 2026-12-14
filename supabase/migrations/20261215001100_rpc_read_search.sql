-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 11/14 · ROLE1 showcase, school feed, F5.1 search, F1.3/FLOW4 committee, F5.3 stats

-- Guest showcase (anon + everyone): reviewed + public + not hidden. Never returns author_id, grades or PII.
create or replace function public.showcase_works(p_query text default null, p_type public.work_type default null,
  p_subject text default null, p_tag text default null, p_school_id uuid default null, p_limit int default 24, p_offset int default 0)
returns table (id uuid, type public.work_type, title text, summary text, subject text, tags text[], cover_path text,
               author_display public.author_display, author_label text, school jsonb, reviewed_at timestamptz, defended boolean)
language sql stable security definer set search_path = ''
as $$
  select w.id, w.type, w.title, w.summary, w.subject, w.tags, w.cover_path, w.author_display,
         case when w.author_display = 'anonymous' then null else w.author_label end,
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
    'author_label', case when w.author_display = 'anonymous' then null else w.author_label end,
    'school', jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en),
    'reviewed_at', w.reviewed_at, 'defended', w.defended_at is not null,
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'file_name', f.file_name, 'mime_type', f.mime_type,
               'size_bytes', f.size_bytes, 'storage_path', f.storage_path) order by f.sort_order, f.created_at)
             from public.work_files f where f.work_id = w.id), '[]'::jsonb))
  from public.works w join public.schools s on s.id = w.school_id
  where w.id = p_work_id and w.status = 'reviewed' and w.visibility = 'public' and not w.is_hidden
$$;

create or replace function public.showcase_initiatives(p_from timestamptz default null, p_to timestamptz default null,
  p_format public.initiative_format default null, p_has_spots boolean default null, p_school_id uuid default null,
  p_query text default null, p_limit int default 24, p_offset int default 0)
returns table (id uuid, title text, summary text, format public.initiative_format, status public.initiative_status,
               starts_at timestamptz, ends_at timestamptz, location text, capacity int, registered_count int, spots_left int,
               organizer_label text, school jsonb, cover_path text, tags text[])
language sql stable security definer set search_path = ''
as $$
  select i.id, i.title, i.summary, i.format, i.status, i.starts_at, i.ends_at, i.location, i.capacity, i.registered_count,
         case when i.capacity is null then null else greatest(i.capacity - i.registered_count, 0) end,
         i.organizer_label, jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en), i.cover_path, i.tags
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
    'school', jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en),
    'partners', coalesce((select jsonb_agg(jsonb_build_object('slug', pa.slug, 'name_ru', pa.name_ru, 'logo_path', pa.logo_path))
                          from public.partners pa where pa.id = any (i.partner_ids) and pa.is_active), '[]'::jsonb))
  from public.initiatives i join public.schools s on s.id = i.school_id
  where i.id = p_initiative_id and i.status in ('published', 'completed') and i.visibility = 'public'
$$;

create or replace function public.showcase_hackathons(p_limit int default 12)
returns table (id uuid, title text, summary text, status public.hackathon_status, starts_at timestamptz, ends_at timestamptz,
               registration_closes_at timestamptz, partner jsonb, school jsonb, cover_path text, teams_count int)
language sql stable security definer set search_path = ''
as $$
  select h.id, h.title, h.summary, h.status, h.starts_at, h.ends_at, h.registration_closes_at,
         (select jsonb_build_object('slug', pa.slug, 'name_ru', pa.name_ru, 'logo_path', pa.logo_path)
          from public.partners pa where pa.id = h.partner_id and pa.is_active),
         jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en), h.cover_path,
         (select count(*)::int from public.hackathon_teams ht where ht.hackathon_id = h.id)
  from public.hackathons h join public.schools s on s.id = h.school_id
  where h.visibility = 'public'
  order by (h.status in ('announced', 'registration_open', 'in_progress')) desc, h.starts_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;

-- School feed for verified members: reviewed school/public works of my school, author masked by author_display.
create or replace function public.school_works(p_query text default null, p_type public.work_type default null,
  p_tag text default null, p_limit int default 24, p_offset int default 0)
returns table (id uuid, type public.work_type, title text, summary text, subject text, tags text[], cover_path text,
               author_display public.author_display, author_label text, author_id uuid, team_id uuid,
               visibility public.visibility, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare v_school uuid := private.member_school_id(); v_q text := btrim(coalesce(p_query, ''));
begin
  if v_school is null then return; end if;
  return query
  select w.id, w.type, w.title, w.summary, w.subject, w.tags, w.cover_path, w.author_display,
         case when w.author_display = 'anonymous' then null else w.author_label end,
         case when w.author_display = 'name' then w.author_id end,
         case when w.author_display = 'name' then w.team_id end,
         w.visibility, w.reviewed_at
  from public.works w
  where w.school_id = v_school and w.status = 'reviewed' and not w.is_hidden and w.visibility in ('school', 'public')
    and (p_type is null or w.type = p_type)
    and (p_tag is null or w.tags @> array[lower(btrim(p_tag))])
    and (v_q = '' or w.search_tsv @@ private.prefix_tsquery(v_q) or w.title ilike '%' || private.escape_like(v_q) || '%')
  order by w.reviewed_at desc nulls last, w.id
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- One work for any signed-in viewer. Privileged viewers get the real author and reviews; others get the mask.
create or replace function public.get_work(p_work_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  w public.works;
  v_team boolean;
  v_staff boolean;
  v_priv boolean;
begin
  if not private.can_view_work(p_work_id) then return null; end if;
  select * into w from public.works where id = p_work_id;
  v_team := v_uid is not null and (w.author_id = v_uid or exists (select 1 from public.team_members tm
                                   where tm.team_id = w.team_id and tm.user_id = v_uid));
  v_staff := private.is_admin() or (w.status <> 'draft' and private.is_staff_of(w.school_id));
  v_priv := v_team or v_staff or exists (select 1 from private.committee_visible_student_ids() s where s = w.author_id);
  return jsonb_build_object(
    'id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary, 'body', w.body, 'subject', w.subject, 'tags', w.tags,
    'links', w.links, 'cover_path', w.cover_path, 'status', w.status, 'visibility', w.visibility, 'author_display', w.author_display,
    'author_label', case when v_priv then (select p.display_name from public.profiles p where p.id = w.author_id)
                         when w.author_display = 'anonymous' then null else w.author_label end,
    'author_id', case when v_priv or w.author_display = 'name' then w.author_id end,
    'team_id', case when v_priv or w.author_display = 'name' then w.team_id end,
    'is_mine', v_team, 'can_edit', private.can_edit_work(w.id),
    'reviewed_at', w.reviewed_at, 'defended', w.defended_at is not null,
    'last_grade', case when v_priv then w.last_grade end,
    'reviews', case when v_team or v_staff then coalesce((
        select jsonb_agg(jsonb_build_object('decision', r.decision, 'grade', r.grade, 'comment', r.comment,
               'defended_at', r.defended_at, 'created_at', r.created_at,
               'reviewer', (select p.display_name from public.profiles p where p.id = r.reviewer_id)) order by r.created_at desc)
        from public.work_reviews r where r.work_id = w.id), '[]'::jsonb) end,
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'file_name', f.file_name, 'mime_type', f.mime_type,
               'size_bytes', f.size_bytes, 'storage_path', f.storage_path) order by f.sort_order, f.created_at)
             from public.work_files f where f.work_id = w.id), '[]'::jsonb));
end $$;

-- F5.1 global search. Each section applies the same visibility rules as the tables/RPCs above.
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
    select 'works'::text, w.id, w.title, coalesce(case when w.author_display = 'anonymous' then null else w.author_label end, ''),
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

-- F1.3 / FLOW4: filters by skills, research topics (interests, work tags, subject), confirmed achievements.
create or replace function public.committee_search(
  p_query text default null, p_skills text[] default null, p_topics text[] default null, p_school_id uuid default null,
  p_grade_min smallint default null, p_grade_max smallint default null, p_min_hours numeric default null,
  p_certificate_kinds public.certificate_kind[] default null, p_work_type public.work_type default null,
  p_limit int default 20, p_offset int default 0)
returns table (student_id uuid, display_name text, grade smallint, school_id uuid, school jsonb, avatar_preset text,
               skills text[], interests text[], research_count int, project_count int, certificates_count int,
               hours_total numeric, rank real)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q text := left(btrim(coalesce(p_query, '')), 100);
  v_tsq tsquery;
  v_like text;
  v_skills text[] := case when p_skills is null then null else private.normalize_tags(p_skills) end;
  v_topics text[] := case when p_topics is null then null else private.normalize_tags(p_topics) end;
begin
  if not (private.is_committee() or private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(v_q) >= 2 then v_tsq := private.prefix_tsquery(v_q); v_like := '%' || private.escape_like(v_q) || '%'; end if;
  return query
  with base as (
    select p.* from public.profiles p
    where p.role = 'student' and p.committee_visible and p.school_verified_at is not null
      and (p_school_id is null or p.school_id = p_school_id)
      and (p_grade_min is null or p.grade >= p_grade_min)
      and (p_grade_max is null or p.grade <= p_grade_max)
      and (v_skills is null or p.skills && v_skills)
  ), vw as (          -- verified works of each candidate (own or team)
    select b.id as student_id, w.*
    from base b join public.works w
      on (w.author_id = b.id or w.team_id in (select tm.team_id from public.team_members tm where tm.user_id = b.id))
    where w.status = 'reviewed' and not w.is_hidden and w.visibility in ('school', 'public')
  ), agg as (
    select b.id,
      (select count(*)::int from vw where vw.student_id = b.id and vw.type = 'research') as research_count,
      (select count(*)::int from vw where vw.student_id = b.id and vw.type = 'project') as project_count,
      (select count(*)::int from public.certificates c where c.recipient_id = b.id and c.status = 'issued') as certificates_count,
      (select coalesce(sum(h.hours), 0) from public.hours_ledger h where h.user_id = b.id) as hours_total,
      (coalesce(ts_rank(b.search_tsv, v_tsq), 0)
        + coalesce((select max(ts_rank(vw.search_tsv, v_tsq)) from vw where vw.student_id = b.id and vw.search_tsv @@ v_tsq), 0))::real as rank
    from base b
  )
  select b.id, b.display_name, b.grade, b.school_id,
         jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en), b.avatar_preset,
         b.skills, b.interests, a.research_count, a.project_count, a.certificates_count, a.hours_total, a.rank
  from base b join agg a on a.id = b.id left join public.schools s on s.id = b.school_id
  where (a.research_count + a.project_count + a.certificates_count > 0 or a.hours_total > 0)   -- at least one verified item
    and (v_tsq is null or b.search_tsv @@ v_tsq or b.display_name ilike v_like
         or exists (select 1 from vw where vw.student_id = b.id and (vw.search_tsv @@ v_tsq or vw.title ilike v_like)))
    and (v_topics is null or b.interests && v_topics
         or exists (select 1 from vw where vw.student_id = b.id and (vw.tags && v_topics or lower(vw.subject) = any (v_topics))))
    and (p_min_hours is null or a.hours_total >= p_min_hours)
    and (p_certificate_kinds is null or exists (select 1 from public.certificates c where c.recipient_id = b.id
                                                and c.status = 'issued' and c.kind = any (p_certificate_kinds)))
    and (p_work_type is null or (p_work_type = 'research' and a.research_count > 0) or (p_work_type = 'project' and a.project_count > 0))
  order by a.rank desc, a.certificates_count desc, a.hours_total desc, b.display_name
  limit least(greatest(coalesce(p_limit, 20), 1), 50) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Verified portfolio for the committee. Every call is written to audit_log (student sees it in my_profile_views).
create or replace function public.committee_student_detail(p_student_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_p public.profiles; v_institution text; v jsonb;
begin
  if not (private.is_committee() or private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_p from public.profiles p
  where p.id = p_student_id and p.role = 'student' and p.committee_visible and p.school_verified_at is not null;
  if not found then raise exception 'student_not_found' using errcode = 'P0002'; end if;
  perform private.check_rate_limit('committee_student_detail', 300, 3600);
  select cm.institution_name into v_institution from public.committee_members cm where cm.user_id = (select auth.uid());
  perform private.audit('committee.view_student', 'profiles', p_student_id::text, v_p.school_id,
    jsonb_build_object('institution', coalesce(v_institution, 'admin')));
  select jsonb_build_object(
    'id', v_p.id, 'display_name', v_p.display_name, 'full_name', pp.full_name, 'grade', v_p.grade, 'avatar_preset', v_p.avatar_preset,
    'bio', v_p.bio, 'skills', v_p.skills, 'interests', v_p.interests,
    'school', (select jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en) from public.schools s where s.id = v_p.school_id),
    'hours_total', (select coalesce(sum(h.hours), 0) from public.hours_ledger h where h.user_id = v_p.id),
    'events_confirmed', (select count(*) from public.initiative_signups s where s.user_id = v_p.id and s.confirmed_at is not null),
    'works', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary,
               'subject', w.subject, 'tags', w.tags, 'grade', w.last_grade, 'reviewed_at', w.reviewed_at, 'defended_at', w.defended_at,
               'team_work', w.team_id is not null) order by w.reviewed_at desc)
             from public.works w
             where (w.author_id = v_p.id or w.team_id in (select tm.team_id from public.team_members tm where tm.user_id = v_p.id))
               and w.status = 'reviewed' and not w.is_hidden and w.visibility in ('school', 'public')), '[]'::jsonb),
    'certificates', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'kind', c.kind, 'title', c.title,
               'issued_at', c.issued_at, 'hours', c.hours, 'grade', c.grade) order by c.issued_at desc)
             from public.certificates c where c.recipient_id = v_p.id and c.status = 'issued'), '[]'::jsonb))
  into v from public.profile_private pp where pp.user_id = v_p.id;
  return v;
end $$;

-- F5.3 basic statistics (coarse for everyone; staff/admin also get activity and queues). G3 instrumentation.
create or replace function public.stats(p_school_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v jsonb;
  v_day date := (now() at time zone 'Asia/Almaty')::date;
  v_staff boolean := private.is_admin() or private.is_staff_of(p_school_id);
begin
  select jsonb_build_object(
    'students', (select count(*) from public.profiles p where p.role = 'student' and p.school_verified_at is not null
                 and (p_school_id is null or p.school_id = p_school_id)),
    'teachers', (select count(*) from public.profiles p where p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified'
                 and (p_school_id is null or p.school_id = p_school_id)),
    'initiatives', (select count(*) from public.initiatives i where i.status in ('published', 'completed')
                    and (p_school_id is null or i.school_id = p_school_id)),
    'participants', (select count(distinct s.user_id) from public.initiative_signups s join public.initiatives i on i.id = s.initiative_id
                     where s.confirmed_at is not null and (p_school_id is null or i.school_id = p_school_id)),
    'volunteer_hours', (select coalesce(sum(h.hours), 0) from public.hours_ledger h where (p_school_id is null or h.school_id = p_school_id)),
    'projects', (select count(*) from public.works w where w.status = 'reviewed' and w.type = 'project'
                 and (p_school_id is null or w.school_id = p_school_id)),
    'research', (select count(*) from public.works w where w.status = 'reviewed' and w.type = 'research'
                 and (p_school_id is null or w.school_id = p_school_id)),
    'certificates', (select count(*) from public.certificates c where c.status = 'issued' and (p_school_id is null or c.school_id = p_school_id)),
    'hackathons', (select count(*) from public.hackathons h where h.visibility <> 'private' and (p_school_id is null or h.school_id = p_school_id)))
  into v;
  if v_staff then
    v := v || jsonb_build_object(
      'dau', (select count(*) from public.activity_days a where a.day = v_day and (p_school_id is null or a.school_id = p_school_id)),
      'wau', (select count(distinct a.user_id) from public.activity_days a where a.day > v_day - 7 and (p_school_id is null or a.school_id = p_school_id)),
      'mau', (select count(distinct a.user_id) from public.activity_days a where a.day > v_day - 30 and (p_school_id is null or a.school_id = p_school_id)),
      'pending_reviews', (select count(*) from public.works w where w.status = 'submitted' and (p_school_id is null or w.school_id = p_school_id)),
      'pending_teachers', (select count(*) from public.profiles p where p.teacher_status = 'pending' and (p_school_id is null or p.school_id = p_school_id)),
      'unverified_students', (select count(*) from public.profiles p where p.role = 'student' and p.onboarded_at is not null
                              and p.school_verified_at is null and (p_school_id is null or p.school_id = p_school_id)),
      'pending_proposals', (select count(*) from public.initiatives i where i.status = 'pending_approval' and (p_school_id is null or i.school_id = p_school_id)),
      'open_reports', (select count(*) from public.reports r where r.status = 'open' and (p_school_id is null or r.school_id = p_school_id)));
  end if;
  return v;
end $$;
