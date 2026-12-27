-- Δ5 · P5 · committee masking, moderation, people search gate, defence date
-- docs/03 §6.7 Δ5 [ROLE4, F1.3, F5.1, N9]; R6 (marks hidden from committees), R28 (school_admin-only moderation)
-- Base bodies: get_work, showcase_works, showcase_work, global_search and can_view_work of 20261225000200 (Δ4 with G7), the rest of
-- 0600, 0900 and 1100. Gap fills (PROGRESS.md › P5 › Decisions): G1, G3 and G7 in review_work, G5, G11 and G16 in
-- committee_search, G6 and G8 in moderate_work, G8 in reports_after_update, G9 at the grants of reports, G10 at the files in Storage,
-- G12 in stats, G13 in global_search, G14 in set_committee_visibility, G15 is committee_shortlist_detail, G17 in get_work.

-- 1. Moderation state on works (docs/01 §7.9) ------------------------------------------------------
alter table public.works
  add column public_hold boolean not null default false,
  add column hidden_reason text;
update public.works set hidden_reason = 'moderation' where is_hidden;      -- everything hidden so far came from moderate_work
alter table public.works
  add constraint works_hidden_reason_ck check (hidden_reason is null or (is_hidden and hidden_reason in ('reports', 'moderation')));

-- 2. Committees read works and certificates only through the audited, masked RPCs (R6) ------------
drop policy works_select on public.works;
create policy works_select on public.works for select to authenticated using (
  author_id = (select auth.uid())
  or team_id in (select private.my_team_ids())
  or (select private.is_admin())
  or (school_id = (select private.staff_school_id()) and status <> 'draft'));

drop policy certificates_select on public.certificates;
create policy certificates_select on public.certificates for select to authenticated using (
  recipient_id = (select auth.uid())
  or (select private.is_admin())
  or school_id = (select private.staff_school_id()));

-- 3. Report details for the school's school_admin only (R28) -----------------------------------------
drop policy reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated using (
  reporter_id = (select auth.uid())
  or school_id = (select private.school_admin_school_id())
  or (select private.is_admin()));

drop policy reports_update on public.reports;
create policy reports_update on public.reports for update to authenticated
  using (school_id = (select private.school_admin_school_id()) or (select private.is_admin()))
  with check (school_id = (select private.school_admin_school_id()) or (select private.is_admin()));

-- G9 (docs/01 §7.9: the reported person never learns who reported). A school_admin reads the reports about their own action too, so
-- nobody reads through the Data API who wrote one. RLS needs no grant on the column it asks for. A new column needs its own grant.
revoke select on public.reports from authenticated;
grant select (id, target_type, target_id, school_id, reason, details, status, resolution_note, resolved_by, resolved_at,
              created_at, updated_at) on public.reports to authenticated;

-- 4. A held work leaves every public path; its school and opted-in committees keep it (§0 item 6) ----
create or replace function private.can_view_work(p_work_id uuid)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  w record;
begin
  select wk.author_id, wk.team_id, wk.school_id, wk.status, wk.visibility, wk.is_hidden, wk.public_hold into w
  from public.works wk where wk.id = p_work_id;
  if not found then return false; end if;
  if v_uid is not null and (w.author_id = v_uid or w.team_id in (select private.my_team_ids())) then return true; end if;   -- G7 of Δ4
  if private.is_admin() then return true; end if;
  if w.status <> 'draft' and w.school_id = private.staff_school_id() then return true; end if;   -- reviewers never see drafts
  if w.is_hidden or w.status <> 'reviewed' or w.visibility = 'private' then return false; end if;
  if w.school_id = private.member_school_id() then return true; end if;                          -- school or public, own school
  if exists (select 1 from private.committee_visible_student_ids() s where s = w.author_id) then return true; end if;
  if w.visibility = 'public' and not w.public_hold then return true; end if;                      -- guests, other schools
  return false;
end $$;

-- G10 (docs/01 §7.11: every portfolio a committee opens is recorded). Listing the bucket named every work its caller may read, and with
-- the ids a committee could read them all past committee_student_detail. Only who edits a work lists its files; the rest opens them by path.
drop policy work_files_read on storage.objects;
create policy work_files_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'work-files' and private.can_read_work_object(name)
  and (not storage.allow_any_operation(array['object.list', 'object.list_v2', 's3.object.list'])
       or private.can_edit_work(private.try_uuid((storage.foldername(name))[1]))));

-- 5. Report triggers (Δ5 item 2) -----------------------------------------------------------------------
create or replace function private.reports_after_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_own boolean;
  v_work public.works;
  v_reporters int;
  v_hide boolean;
begin
  perform private.check_rate_limit('report', 10, 86400);                                        -- docs/03 §8.12
  v_own := case new.target_type
    when 'work' then exists (select 1 from public.works w where w.id = new.target_id
                             and (w.author_id = new.reporter_id or exists (select 1 from public.team_members tm
                                  where tm.team_id = w.team_id and tm.user_id = new.reporter_id)))
    when 'initiative' then exists (select 1 from public.initiatives i where i.id = new.target_id and i.created_by = new.reporter_id)
    when 'team' then exists (select 1 from public.team_members tm where tm.team_id = new.target_id and tm.user_id = new.reporter_id)
    when 'hackathon' then exists (select 1 from public.hackathons h where h.id = new.target_id and h.created_by = new.reporter_id)
    when 'profile' then new.target_id = new.reporter_id
  end;
  if coalesce(v_own, false) then raise exception 'cannot_report_own' using errcode = 'P0001'; end if;

  perform private.notify(p.id, 'report.new',
    jsonb_build_object('report_id', new.id, 'target_type', new.target_type, 'target_id', new.target_id, 'reason', new.reason),
    '/teacher/school?view=reports')
  from public.profiles p
  where p.school_id = new.school_id and p.role = 'school_admin' and p.teacher_status = 'verified';

  if new.target_type = 'work' then
    select * into v_work from public.works where id = new.target_id for update;
    if found then
      select count(distinct r.reporter_id) into v_reporters from public.reports r
      where r.target_type = 'work' and r.target_id = new.target_id and r.status = 'open';
      v_hide := v_reporters >= 3 or (new.reason = 'personal_data' and private.is_staff_of(v_work.school_id));
      update public.works set
        public_hold = true,
        is_hidden = is_hidden or v_hide,
        hidden_reason = case when v_hide and not is_hidden then 'reports' else hidden_reason end
      where id = new.target_id;
    end if;
  end if;
  return null;
end $$;
create trigger reports_after_insert after insert on public.reports
  for each row execute function private.reports_after_insert();

create or replace function private.reports_after_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status and new.status in ('resolved', 'dismissed') then
    perform private.notify(new.reporter_id, 'report.resolved', jsonb_build_object('report_id', new.id), null);
    if new.status = 'dismissed' and new.target_type = 'work' then
      perform 1 from public.works w where w.id = new.target_id for update;      -- G8: a report that is coming in holds this row: wait, then look
      if not exists (
           select 1 from public.reports r where r.target_type = 'work' and r.target_id = new.target_id and r.status = 'open') then
        update public.works set
          public_hold = false,
          is_hidden = case when hidden_reason = 'reports' then false else is_hidden end,
          hidden_reason = case when hidden_reason = 'reports' then null else hidden_reason end
        where id = new.target_id;
      end if;
    end if;
  end if;
  return null;
end $$;
create trigger reports_after_update after update of status on public.reports
  for each row execute function private.reports_after_update();
grant execute on function private.reports_after_insert(), private.reports_after_update() to service_role;   -- docs/03 §7.5; keeps the schema identical when Δ6 was pushed before Δ5

-- 6. moderate_work: the school's school_admin or admin; records why (Δ5 items 2 and 4) ----------------
create or replace function public.moderate_work(p_work_id uuid, p_hidden boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_w public.works;
begin
  if p_hidden is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found then raise exception 'work_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_w.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.works set
    is_hidden = p_hidden,
    hidden_reason = case when p_hidden then 'moderation' end,
    public_hold = public_hold and (p_hidden or exists (select 1 from public.reports r                 -- G8: not while a report is open
                    where r.target_type = 'work' and r.target_id = p_work_id and r.status = 'open'))
  where id = p_work_id;
  if p_hidden and v_w.hidden_reason is distinct from 'moderation' then                       -- G6: one notice, also when two hide it at once
    perform private.notify(v_w.author_id, 'work.hidden', jsonb_build_object('work_id', v_w.id, 'title', v_w.title,
      'reason', left(p_reason, 300)), '/projects/' || v_w.id);
  end if;
  perform private.audit(case when p_hidden then 'work.hide' else 'work.unhide' end, 'works', p_work_id::text, v_w.school_id,
    jsonb_build_object('reason', left(p_reason, 300)));
end $$;

-- 7. review_work gains the defence date: a new overload, so drop the 0900 function first (Δ5 item 5) --
drop function public.review_work(uuid, public.work_status, smallint, text, boolean);
create function public.review_work(p_work_id uuid, p_decision public.work_status, p_grade smallint default null,
  p_comment text default null, p_defended boolean default false, p_defended_on date default null,
  p_submitted_at timestamptz default null, p_expected public.work_status default null)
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
  v_today date := (now() at time zone 'Asia/Almaty')::date;
  v_first date;
  v_defended_at timestamptz;
  v_confirmed uuid[];
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found then raise exception 'work_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_staff_of(v_w.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  p_defended := coalesce(p_defended, false);
  if p_decision is null or p_decision not in ('needs_revision', 'reviewed') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;
  -- G7 (docs/01 §7.6): the first decision wins. «На доработку» for a waiting work is no reopening when a colleague accepted it a moment ago
  if p_expected is not null and v_w.status <> p_expected then raise exception 'not_reviewable' using errcode = 'P0001'; end if;
  if not (v_w.status = 'submitted'
       or (v_w.status = 'reviewed' and p_decision = 'reviewed' and p_defended and v_w.defended_at is null)   -- record a defence later
       or (v_w.status = 'reviewed' and p_decision = 'needs_revision')) then                                  -- reopen
    raise exception 'not_reviewable' using errcode = 'P0001';
  end if;
  -- G3: the decision is about the sending the teacher has read; without p_submitted_at the check is left out
  if p_submitted_at is not null and v_w.submitted_at is distinct from p_submitted_at then
    raise exception 'work_changed' using errcode = 'P0001';
  end if;
  if p_decision = 'reviewed' and p_grade is null then raise exception 'grade_required' using errcode = 'P0001'; end if;
  if p_grade is not null and (p_grade < 1 or p_grade > 5) then raise exception 'invalid_input' using errcode = '22023'; end if;
  if p_decision = 'needs_revision' and coalesce(char_length(btrim(p_comment)), 0) = 0 then
    raise exception 'comment_required' using errcode = 'P0001';
  end if;

  if p_defended and p_decision = 'reviewed' then                   -- the defence date, at 12:00 Asia/Almaty
    p_defended_on := coalesce(p_defended_on, v_today);
    -- lower bound of the first submission: submitted_at is overwritten on resubmission, the work existed since created_at
    v_first := (least(v_w.created_at, v_w.submitted_at,
                 (select min(wr.created_at) from public.work_reviews wr where wr.work_id = v_w.id))
                at time zone 'Asia/Almaty')::date;
    if p_defended_on > v_today or p_defended_on < v_first then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_defended_at := (p_defended_on + time '12:00') at time zone 'Asia/Almaty';
  else
    p_defended_on := null;
  end if;

  insert into public.work_reviews (work_id, reviewer_id, decision, grade, comment, defended_at)
  values (p_work_id, v_uid, p_decision, p_grade, left(p_comment, 5000), v_defended_at)
  returning * into v_review;
  update public.works set status = p_decision, reviewed_at = now(), last_grade = coalesce(p_grade, last_grade),
    defended_at = coalesce(defended_at, v_review.defended_at)
  where id = p_work_id;

  -- G1 (N8, N9): the author and the team members whom the school still confirms as its students
  select coalesce(array_agg(p.id), '{}') into v_confirmed from public.profiles p
  where p.school_id = v_w.school_id and p.school_verified_at is not null
    and (p.id = v_w.author_id or p.id in (select tm.user_id from public.team_members tm where tm.team_id = v_w.team_id));

  if v_review.defended_at is not null then
    for r in select u.id from unnest(v_confirmed) u (id) loop
      v_cert := private.issue_certificate('project_defense', r.id, v_w.school_id, v_w.title, v_uid,
                  p_work => v_w.id, p_review => v_review.id, p_grade => p_grade);
      if v_cert.review_id = v_review.id then                      -- issued by this call: freeze the date in its snapshot
        update public.certificates set snapshot = snapshot || jsonb_build_object('defended_on', p_defended_on)
        where id = v_cert.id;
      end if;
      v_codes := v_codes || v_cert.code;
    end loop;
  end if;

  perform private.notify(u.id, case when p_decision = 'reviewed' then 'work.reviewed' else 'work.needs_revision' end,
    jsonb_build_object('work_id', v_w.id, 'title', v_w.title, 'grade', p_grade), '/projects/' || v_w.id)
  from (select v_w.author_id as id union select unnest(v_confirmed)) u;
  perform private.audit('work.review', 'works', v_w.id::text, v_w.school_id,
    jsonb_build_object('decision', p_decision, 'grade', p_grade, 'defended', p_defended, 'defended_on', p_defended_on));
  return query select p_decision, v_review.id, v_codes;
end $$;
revoke execute on function public.review_work(uuid, public.work_status, smallint, text, boolean, date, timestamptz, public.work_status)
  from public, anon;
grant execute on function public.review_work(uuid, public.work_status, smallint, text, boolean, date, timestamptz, public.work_status)
  to authenticated;

-- G5: the id ends the order. Students who are equal in the rest had no fixed one, so a page could repeat or leave out somebody.
-- G11: the works of a student are found by author and by team, each through its index; one condition with «or» compared every student
-- with every work. Base body: 1100, nothing else changed.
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
  ), vw as (          -- verified works of each candidate (own or team), G11
    select o.student_id, w.*
    from (select b.id as student_id, w1.id as work_id from base b join public.works w1 on w1.author_id = b.id
          union
          select b.id, w2.id from base b join public.team_members tm on tm.user_id = b.id join public.works w2 on w2.team_id = tm.team_id) o
      join public.works w on w.id = o.work_id
    where w.status = 'reviewed' and not w.is_hidden and w.visibility in ('school', 'public')
  ), won as (         -- what the works of a candidate come to, read once
    select vw.student_id,
      count(*) filter (where vw.type = 'research')::int as research_count,
      count(*) filter (where vw.type = 'project')::int as project_count,
      max(ts_rank(vw.search_tsv, v_tsq)) filter (where vw.search_tsv @@ v_tsq) as rank,
      bool_or(vw.search_tsv @@ v_tsq or vw.title ilike v_like) as says_it,
      bool_or(vw.tags && v_topics or lower(vw.subject) = any (v_topics)) as on_topic
    from vw group by vw.student_id
  ), agg as (
    select b.id, coalesce(o.research_count, 0) as research_count, coalesce(o.project_count, 0) as project_count,
      (select count(*)::int from public.certificates c where c.recipient_id = b.id and c.status = 'issued') as certificates_count,
      (select coalesce(sum(h.hours), 0) from public.hours_ledger h where h.user_id = b.id) as hours_total,
      (coalesce(ts_rank(b.search_tsv, v_tsq), 0) + coalesce(o.rank, 0))::real as rank, o.says_it, o.on_topic
    from base b left join won o on o.student_id = b.id
  )
  select b.id, b.display_name, b.grade, b.school_id,
         jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en), b.avatar_preset,
         b.skills, b.interests, a.research_count, a.project_count, a.certificates_count, a.hours_total, a.rank
  from base b join agg a on a.id = b.id left join public.schools s on s.id = b.school_id
  where (a.research_count + a.project_count + a.certificates_count > 0 or a.hours_total > 0)   -- at least one verified item
    and (v_like is null or b.search_tsv @@ v_tsq or b.display_name ilike v_like                          -- G16: signs alone leave no v_tsq
         or a.says_it)
    and (v_topics is null or b.interests && v_topics
         or a.on_topic)
    and (p_min_hours is null or a.hours_total >= p_min_hours)
    and (p_certificate_kinds is null or exists (select 1 from public.certificates c where c.recipient_id = b.id
                                                and c.status = 'issued' and c.kind = any (p_certificate_kinds)))
    and (p_work_type is null or (p_work_type = 'research' and a.research_count > 0) or (p_work_type = 'project' and a.project_count > 0))
  order by a.rank desc, a.certificates_count desc, a.hours_total desc, b.display_name, b.id                -- G5
  limit least(greatest(coalesce(p_limit, 20), 1), 50) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- 8. committee_student_detail: no marks; reviewer per work; hours per initiative (Δ5 item 1) -----------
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
    'hours_by_initiative', coalesce((select jsonb_agg(jsonb_build_object('title', x.title, 'ends_at', x.ends_at, 'hours', x.hours)
               order by x.ends_at desc nulls last)
             from (select i.title, i.ends_at, sum(h.hours) as hours
                   from public.hours_ledger h left join public.initiatives i on i.id = h.initiative_id
                   where h.user_id = v_p.id
                   group by h.initiative_id, i.title, i.ends_at
                   having sum(h.hours) > 0) x), '[]'::jsonb),
    'works', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary,
               'subject', w.subject, 'tags', w.tags, 'reviewed_at', w.reviewed_at, 'defended_at', w.defended_at,
               'team_work', w.team_id is not null,
               'reviewer', (select p.display_name from public.work_reviews r join public.profiles p on p.id = r.reviewer_id
                            where r.work_id = w.id and r.decision = 'reviewed' order by r.created_at desc limit 1))
               order by w.reviewed_at desc)
             from public.works w
             where (w.author_id = v_p.id or w.team_id in (select tm.team_id from public.team_members tm where tm.user_id = v_p.id))
               and w.status = 'reviewed' and not w.is_hidden and w.visibility in ('school', 'public')), '[]'::jsonb),
    'certificates', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'kind', c.kind, 'title', c.title,
               'issued_at', c.issued_at, 'hours', c.hours) order by c.issued_at desc)
             from public.certificates c where c.recipient_id = v_p.id and c.status = 'issued'), '[]'::jsonb))
  into v from public.profile_private pp where pp.user_id = v_p.id;
  return v;
end $$;

-- 9. The Δ4 bodies of the masked reads and of the search, with these edits only: marks for the author, the team and staff, and links
--    of a work for the school for that school (get_work);
--    a held work leaves the showcase (showcase_works, showcase_work) and the public part of the search; people in the search only for
--    staff, committees and the admin (global_search). Signatures and grants stay.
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
  v_links boolean;    -- G17: may this viewer open the links?
begin
  if not private.can_view_work(p_work_id) then return null; end if;
  select * into w from public.works where id = p_work_id;
  v_team := v_uid is not null and (w.author_id = v_uid or coalesce(w.team_id in (select private.my_team_ids()), false));   -- G7
  v_staff := private.is_admin() or (w.status <> 'draft' and private.is_staff_of(w.school_id));
  v_priv := v_team or v_staff or exists (select 1 from private.committee_visible_student_ids() s where s = w.author_id);
  v_member := coalesce(w.school_id = private.member_school_id(), false);
  v_names := v_priv or (w.author_display = 'name' and v_member) or private.public_file_names_allowed(w.id);                -- G19
  v_links := w.visibility = 'public' or v_team or v_staff or v_member;                                                    -- G17
  return jsonb_build_object(
    'id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary, 'body', w.body, 'subject', w.subject, 'tags', w.tags,
    'links', case when v_links then w.links else '[]'::jsonb end, 'links_withheld', not v_links and w.links <> '[]'::jsonb,
    'cover_path', w.cover_path, 'status', w.status, 'visibility', w.visibility, 'author_display', w.author_display,
    'author_label', case when v_priv then (select p.display_name from public.profiles p where p.id = w.author_id)
                         when w.author_display = 'anonymous' then null
                         when v_member then w.author_label
                         else w.public_author_label end,                          -- Δ4: outsiders read it as a public work
    'author_id', case when v_priv or (v_member and w.author_display = 'name') then w.author_id end,
    'team_id', case when v_priv or (v_member and w.author_display = 'name') then w.team_id end,
    'is_mine', v_team, 'can_edit', private.can_edit_work(w.id),
    'reviewed_at', w.reviewed_at, 'defended', w.defended_at is not null,
    'last_grade', case when v_team or v_staff then w.last_grade end,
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
  where w.status = 'reviewed' and w.visibility = 'public' and not w.is_hidden and not w.public_hold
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
  where w.id = p_work_id and w.status = 'reviewed' and w.visibility = 'public' and not w.is_hidden and not w.public_hold
$$;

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
           case when v_uid is null or w.school_id <> v_staff then '/explore/works/' else '/projects/' end || w.id::text,   -- G13
           (coalesce(ts_rank(w.search_tsv, v_tsq), 0) + case when w.title ilike v_like then 0.5 else 0 end)::real
    from public.works w
    where (w.search_tsv @@ v_tsq or w.title ilike v_like)
      and ((w.status = 'reviewed' and not w.is_hidden and w.visibility = 'public'
            and (not w.public_hold or w.school_id = v_member))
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

  if 'profiles' = any (v_sections) and (v_staff is not null or v_committee or v_admin) then   -- never for guests or students (N6, CAP-E6)
    return query
    select 'profiles'::text, p.id, p.display_name,
           case when p.role = 'student' then coalesce(p.grade::text || ' · ', '') || private.text_array_to_text(p.skills[1:3])
                else coalesce(p.staff_title, '') end,
           case when v_committee then '/committee/students/' || p.id::text end,
           (coalesce(ts_rank(p.search_tsv, v_tsq), 0) + case when p.display_name ilike v_like then 0.5 else 0 end)::real
    from public.profiles p
    where (p.search_tsv @@ v_tsq or p.display_name ilike v_like)
      and (p.school_id = v_staff
        or (v_committee and p.role = 'student' and p.committee_visible and p.school_verified_at is not null)
        or v_admin)
    order by 6 desc limit v_limit;
  end if;
end $$;

-- 10. G12: «Ученики ждут подтверждения» counts the people of the list it opens. Base body: 1100, nothing else changed.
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
                              and p.school_verified_at is null and (p_school_id is null or p.school_id = p_school_id)
                              and not exists (select 1 from public.profile_private pp                       -- G12: «не наш ученик» waits for nobody
                                              where pp.user_id = p.id and pp.membership_declined_at is not null)),
      'pending_proposals', (select count(*) from public.initiatives i where i.status = 'pending_approval' and (p_school_id is null or i.school_id = p_school_id)),
      'open_reports', (select count(*) from public.reports r where r.status = 'open' and (p_school_id is null or r.school_id = p_school_id)));
  end if;
  return v;
end $$;

-- 11. G14 [N9, R25]: consent is what the school records («ученику уже 18» too). The year of birth is written by the student, so it no
-- longer stands in for a parent. Base body: 20261216000100 (Δ2), nothing else changed.
create or replace function public.set_committee_visibility(p_visible boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_p public.profiles;
  v_consent timestamptz;
  v_require boolean;
begin
  if p_visible is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select * into v_p from public.profiles where id = v_uid for update;
  if not found or v_p.role <> 'student' or v_p.school_verified_at is null then
    raise exception 'only_verified_students' using errcode = '42501';
  end if;
  if p_visible then
    if coalesce(v_p.grade, 0) < 9 then raise exception 'grade_too_low' using errcode = 'P0001'; end if;   -- Δ2
    select pp.guardian_consent_at into v_consent from public.profile_private pp where pp.user_id = v_uid;
    select s.require_guardian_consent into v_require from public.schools s where s.id = v_p.school_id;
    if coalesce(v_require, true) and v_consent is null then
      raise exception 'guardian_consent_required' using errcode = 'P0001';
    end if;
  end if;
  update public.profiles set committee_visible = p_visible where id = v_uid;   -- false also clears shortlists (trigger)
  perform private.audit(case when p_visible then 'committee.opt_in' else 'committee.opt_out' end, 'profiles', v_uid::text, v_p.school_id);
  return p_visible;
end $$;

-- 12. G15: the list of a committee for a file, each student once through the audited function. It is one transaction: when the limit of the
-- hour refuses one of them, the views noted until then are taken back too, because nobody gets a file.
create or replace function public.committee_shortlist_detail()
returns table (student jsonb, note text) language plpgsql security definer set search_path = ''
as $$
declare r record;
begin
  if not (private.is_committee() or private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  for r in
    select s.student_id, s.note as words
    from public.shortlists s
    join public.profiles p on p.id = s.student_id and p.role = 'student' and p.committee_visible and p.school_verified_at is not null
    where s.owner_id = (select auth.uid())
    order by s.created_at desc, s.id
    limit 50
  loop
    begin
      student := public.committee_student_detail(r.student_id);
    exception when no_data_found then continue;   -- has closed the profile in this very moment
    end;
    note := r.words;
    return next;
  end loop;
end $$;
revoke execute on function public.committee_shortlist_detail() from public, anon;
grant execute on function public.committee_shortlist_detail() to authenticated, service_role;
