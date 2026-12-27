-- P7 hardening: five gaps found while building P7 (not in docs/03 §6.7; each recorded in PROGRESS.md), gap fill G2 in item 1,
-- G3 (item 6), G4 (in item 5), G5, G6 and G9 (in item 4), G7, G8, G10 and G11 (items 7 to 10)

-- 1. CAP-A7 (docs/01 §3.3, §8.3; US-QA-01): students' email and phone are never readable through the Data API.
--    The owner sees their own email from the Auth session and everything in export_my_data(); staff keep legal names.
--    From now on profile_private uses column-level SELECT grants: a new column needs its own `grant select (col)`.
--    G2 (N6, N9): neither are the parent's name and contact; the school_admin, who records the consent, reads them through
--    student_guardian().
do $$
declare v_cols text;
begin
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
  from pg_attribute a
  where a.attrelid = 'public.profile_private'::regclass and a.attnum > 0 and not a.attisdropped
    and a.attname not in ('email', 'phone', 'guardian_name', 'guardian_contact');
  execute 'revoke select on public.profile_private from authenticated';
  execute format('grant select (%s) on public.profile_private to authenticated', v_cols);
end $$;

create or replace function public.student_guardian(p_user_id uuid)
returns table (guardian_name text, guardian_contact text)
language sql stable security definer set search_path = ''
as $$
  select pp.guardian_name, pp.guardian_contact
  from public.profile_private pp join public.profiles p on p.id = pp.user_id
  where pp.user_id = p_user_id and p.role = 'student'
    and (coalesce((select private.is_admin()), false) or private.is_school_admin_of(p.school_id))
$$;

-- 2. US-CERT-02: cached certificate PDFs (bucket `certificates`) open only for the holder, staff of the holder's
--    school and admin. Committees verify on /verify; Δ5 removed their certificates_select branch, this helper kept it.
create or replace function private.can_view_certificate_owner(p_recipient_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(p_recipient_id = (select auth.uid()), false)
      or (select private.is_admin())
      or exists (select 1 from public.profiles p where p.id = p_recipient_id and p.school_id = (select private.staff_school_id()))
$$;

-- 3. Admin health card (docs/01 §4.2 `/admin` "health"; docs/04 §7.4 and GO-A06 keep-alive check).
create or replace function public.admin_health()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not coalesce(private.is_admin(), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'server_time', now(),
    'jobs', coalesce((select jsonb_object_agg(j.task, j.last_run_at) from private.job_runs j), '{}'::jsonb),
    'telegram', jsonb_build_object(
      'linked', (select count(*) from public.telegram_links t where not t.is_blocked),
      'blocked', (select count(*) from public.telegram_links t where t.is_blocked),
      'pending', (select count(*) from public.notifications n where n.telegram_status = 'pending'),
      'failed_24h', (select count(*) from public.notifications n
                     where n.telegram_status = 'failed' and n.created_at > now() - interval '24 hours'),
      'last_bot_activity', (select max(t.last_interaction_at) from public.telegram_links t)),
    'errors_24h', (select count(*) from public.analytics_events e
                   where e.event in ('server_error', 'client_error') and e.created_at > now() - interval '24 hours'),
    'storage_bytes', (select coalesce(sum(f.size_bytes), 0) from public.work_files f));
end $$;

-- 4. US-CERT-04 corrections (docs/01 §7.4, §7.12, J-10 step 6): the school's school_admin (admin: any time) replaces a
--    wrong certificate within 7 days. The old row is revoked and releases its idempotency keys (signup, defence,
--    hackathon) so the same source carries the new certificate. New hours are a corrected total, as in P3's
--    adjust_hours: the ledger gets the difference to what it already holds for that signup (confirmation row plus any
--    adjustments, so an earlier adjust_hours is never counted twice) and the signup's hours follow.
--    G9: after a revocation the hours may be corrected as well («Изменить часы»). The old certificate then never comes back beside
--    another number (revoke_certificate below); a corrected one takes its place, straight from the revoked one (docs/01 US-CERT-04:
--    «and a corrected one can be issued»). Without p_hours it says what is booked by now.
create or replace function public.reissue_certificate(p_code text, p_reason text, p_hours numeric default null,
  p_title text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_c public.certificates;
  v_new public.certificates;
  v_kind public.certificate_kind;
  v_hours numeric;
  v_booked numeric;
  v_delta numeric;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_c from public.certificates where code = private.normalize_certificate_code(p_code) for update;
  if not found then raise exception 'certificate_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.recipient_id is null or (v_c.status = 'revoked' and coalesce(v_c.revoke_reason, '') like 'reissued:%') then
    raise exception 'invalid_transition' using errcode = 'P0001';            -- nobody holds it, or it was replaced already
  end if;
  if not private.is_admin() and v_c.issued_at < now() - interval '7 days' then
    raise exception 'correction_window_closed' using errcode = 'P0001';
  end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  if p_title is not null and char_length(btrim(p_title)) not between 3 and 200 then
    raise exception 'title_required' using errcode = '22023';
  end if;
  v_kind := v_c.kind;
  v_hours := v_c.hours;
  perform 1 from public.initiative_signups where id = v_c.signup_id for no key update;   -- G11: adjust_hours waits, or this waits for it
  select coalesce(sum(h.hours), 0) into v_booked from public.hours_ledger h
  where h.user_id = v_c.recipient_id and h.initiative_id = v_c.initiative_id;   -- what is booked, as adjust_hours reads it
  if p_hours is null and v_c.signup_id is not null and v_c.kind in ('volunteer_hours', 'participation') then p_hours := v_booked; end if;
  if p_hours is not null then
    if v_c.kind not in ('volunteer_hours', 'participation') then raise exception 'invalid_input' using errcode = '22023'; end if;
    if p_hours < 0 or p_hours > 24 then raise exception 'invalid_hours' using errcode = '22023'; end if;
    v_hours := case when p_hours > 0 then round(p_hours, 1) end;
    v_kind := case when p_hours > 0 then 'volunteer_hours'::public.certificate_kind else 'participation'::public.certificate_kind end;  -- R9
  end if;

  update public.certificates set status = 'revoked', revoked_at = coalesce(revoked_at, now()), revoked_by = v_uid,
    revoke_reason = left('reissued: ' || btrim(p_reason), 500), pdf_path = null,
    signup_id = null, hackathon_id = null,
    work_id = case when kind = 'project_defense' then null else work_id end
  where id = v_c.id;
  v_new := private.issue_certificate(v_kind, v_c.recipient_id, v_c.school_id, coalesce(btrim(p_title), v_c.title), v_uid,
    p_initiative => v_c.initiative_id, p_signup => v_c.signup_id, p_work => v_c.work_id, p_review => v_c.review_id,
    p_hackathon => v_c.hackathon_id, p_hours => v_hours, p_grade => v_c.grade, p_extra_partners => v_c.partner_ids);
  -- G5: what only the first issue knows, the place of an award and the day of a defence, goes along
  update public.certificates set snapshot = snapshot || jsonb_strip_nulls(jsonb_build_object(
    'place', v_c.snapshot -> 'place', 'defended_on', v_c.snapshot -> 'defended_on')) where id = v_new.id;

  v_delta := 0;
  if p_hours is not null and v_c.signup_id is not null then
    v_delta := coalesce(v_hours, 0) - v_booked;
    if v_delta <> 0 then
      insert into public.hours_ledger (user_id, school_id, initiative_id, signup_id, hours, kind, note, approved_by)
      values (v_c.recipient_id, v_c.school_id, v_c.initiative_id, null, v_delta, 'adjustment',
              left('certificate ' || v_new.code || ': ' || btrim(p_reason), 500), v_uid);
    end if;
    update public.initiative_signups set hours = coalesce(v_hours, 0) where id = v_c.signup_id;
  end if;

  perform private.notify(v_c.recipient_id, 'certificate.revoked',
    jsonb_build_object('code', v_c.code, 'title', v_c.title, 'replaced_by', v_new.code), '/me/certificates');
  perform private.audit('certificate.reissue', 'certificates', v_new.id::text, v_c.school_id,
    jsonb_build_object('old', v_c.code, 'new', v_new.code, 'reason', left(p_reason, 500), 'hours_delta', v_delta));
  return v_new.code;
end $$;

-- G6 (docs/03 §6.7, item 4 of the hardening: «a row revoked as `reissued:` is never reinstated»): the database keeps it, not only the
-- screen; and a certificate is revoked once, so nobody writes over the reason. Base body: 1000, one condition more. And G9: one whose
-- hours were corrected since would say something untrue again, so it is refused as well: «Исправить грамоту» gives the student a new one.
create or replace function public.revoke_certificate(p_code text, p_reason text default null, p_reinstate boolean default false)
returns public.certificate_status language plpgsql security definer set search_path = ''
as $$
declare v_c public.certificates; v_uid uuid := (select auth.uid());
begin
  p_reinstate := coalesce(p_reinstate, false);
  select * into v_c from public.certificates where code = private.normalize_certificate_code(p_code) for update;
  if not found then raise exception 'certificate_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)
          or (not p_reinstate and coalesce(v_c.issued_by = v_uid, false) and private.is_staff_of(v_c.school_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if (p_reinstate and (v_c.status <> 'revoked' or v_c.revoke_reason like 'reissued:%'))   -- a replaced one never comes back
     or (not p_reinstate and v_c.status <> 'issued') then                                 -- nor is its reason written over
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if p_reinstate then
    if v_c.recipient_id is null then raise exception 'recipient_deleted' using errcode = 'P0001'; end if;
    perform 1 from public.initiative_signups where id = v_c.signup_id for no key update;                                  -- G11
    if v_c.signup_id is not null and v_c.kind in ('volunteer_hours', 'participation') and coalesce(v_c.hours, 0) <>
       (select coalesce(sum(h.hours), 0) from public.hours_ledger h where h.user_id = v_c.recipient_id and h.initiative_id = v_c.initiative_id) then
      raise exception 'invalid_transition' using errcode = 'P0001';
    end if;
    update public.certificates set status = 'issued', revoked_at = null, revoked_by = null, revoke_reason = null where id = v_c.id;
  else
    if coalesce(char_length(btrim(p_reason)), 0) = 0 then raise exception 'reason_required' using errcode = 'P0001'; end if;
    update public.certificates set status = 'revoked', revoked_at = now(), revoked_by = v_uid,
      revoke_reason = left(btrim(p_reason), 500), pdf_path = null   -- server deletes the cached PDF
    where id = v_c.id;
    perform private.notify(v_c.recipient_id, 'certificate.revoked', jsonb_build_object('code', v_c.code, 'title', v_c.title), '/me/certificates');
  end if;
  perform private.audit(case when p_reinstate then 'certificate.reinstate' else 'certificate.revoke' end, 'certificates', v_c.id::text,
    v_c.school_id, jsonb_build_object('code', v_c.code, 'reason', left(p_reason, 500)));
  return case when p_reinstate then 'issued'::public.certificate_status else 'revoked'::public.certificate_status end;
end $$;

-- 5. docs/01 §7.8 (P4 hand-off): the guest hackathon sheet shows team size and, once finished, places by team name only.
drop function public.showcase_hackathons(int);
create function public.showcase_hackathons(p_limit int default 12)
returns table (id uuid, title text, summary text, status public.hackathon_status, starts_at timestamptz, ends_at timestamptz,
               registration_closes_at timestamptz, partner jsonb, school jsonb, cover_path text, teams_count int,
               min_team_size smallint, max_team_size smallint, results jsonb)
language sql stable security definer set search_path = ''
as $$
  select h.id, h.title, h.summary,
         case when h.status = 'registration_open' and (h.registration_opens_at > now() or h.registration_closes_at <= now())
              then 'announced'::public.hackathon_status else h.status end,        -- G4: open only inside its window, as in the app
         h.starts_at, h.ends_at, h.registration_closes_at,
         (select jsonb_build_object('slug', pa.slug, 'name_ru', pa.name_ru, 'logo_path', pa.logo_path)
          from public.partners pa where pa.id = h.partner_id and pa.is_active),
         jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en), h.cover_path,
         (select count(*)::int from public.hackathon_teams ht where ht.hackathon_id = h.id),
         h.min_team_size, h.max_team_size,
         case when h.status = 'finished' then
           (select coalesce(jsonb_agg(jsonb_build_object('place', ht.rank, 'team', t.name) order by ht.rank), '[]'::jsonb)
            from public.hackathon_teams ht join public.teams t on t.id = ht.team_id
            where ht.hackathon_id = h.id and ht.rank between 1 and 3) end
  from public.hackathons h join public.schools s on s.id = h.school_id
  where h.visibility = 'public'
  order by (h.status in ('announced', 'registration_open', 'in_progress')) desc, h.starts_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;

revoke execute on function public.admin_health(), public.reissue_certificate(text, text, numeric, text), public.student_guardian(uuid),
  public.showcase_hackathons(int) from public, anon;
grant execute on function public.admin_health(), public.reissue_certificate(text, text, numeric, text), public.student_guardian(uuid)
  to authenticated, service_role;
grant execute on function public.showcase_hackathons(int) to anon, authenticated, service_role;

-- 6. G3 (N9): profiles_select lets schoolmates and staff read the card of a person; when that person was here last is no part of
--    it. No screen shows last_active_on or updated_at, so they leave the select grant: a new column of profiles needs its own.
do $$
declare v_cols text;
begin
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
  from pg_attribute a
  where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
    and a.attname not in ('last_active_on', 'updated_at');
  execute 'revoke select on public.profiles from authenticated';
  execute format('grant select (%s) on public.profiles to authenticated', v_cols);
end $$;

-- 7. G7 (N5): guests read the names of the teams on places 1 to 3, so a name stays what the organiser saw. Members are frozen from the
--    start of the hackathon on (Δ4, G4), the name now too.
create or replace function private.teams_before_rename()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not coalesce(private.is_admin(), false) and private.team_frozen(old.id) then
    raise exception 'team_frozen' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function private.teams_before_rename() from public, anon, authenticated;
create trigger teams_before_rename before update of name on public.teams
  for each row when (new.name is distinct from old.name) execute function private.teams_before_rename();

-- 8. G8: a double tap on «Выдать» may reach two servers. The app asks whether the same award has just been issued, but only within
--    one server; here the second call waits for the first one and gets its code instead of a second award. Base body: 1000.
create or replace function public.issue_award_certificate(p_user_id uuid, p_title text, p_kind public.certificate_kind default 'award',
                                                          p_hackathon_id uuid default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_school uuid; v_cert public.certificates; v_code text;
begin
  if p_kind not in ('award', 'hackathon') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  select p.school_id into v_school from public.profiles p where p.id = p_user_id and p.role = 'student';
  if v_school is null then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not coalesce(private.is_admin() or private.is_staff_of(v_school), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_title)), 0) < 3 then raise exception 'title_required' using errcode = '22023'; end if;
  if p_kind = 'award' and p_hackathon_id is null then
    perform pg_advisory_xact_lock(hashtextextended(concat_ws('|', (select auth.uid()), p_user_id, btrim(p_title)), 0));
    select c.code into v_code from public.certificates c
    where c.kind = 'award' and c.status = 'issued' and c.hackathon_id is null and c.recipient_id = p_user_id
      and c.issued_by = (select auth.uid()) and c.title = btrim(p_title) and c.issued_at > now() - interval '2 minutes'
    order by c.issued_at desc limit 1;
    if v_code is not null then return v_code; end if;
  end if;
  v_cert := private.issue_certificate(p_kind, p_user_id, v_school, btrim(p_title), (select auth.uid()), p_hackathon => p_hackathon_id,
    p_extra_partners => coalesce((select array[h.partner_id] from public.hackathons h where h.id = p_hackathon_id and h.partner_id is not null), '{}'));
  perform private.audit('certificate.award', 'certificates', v_cert.id::text, v_school, jsonb_build_object('kind', p_kind, 'title', p_title));
  return v_cert.code;
end $$;

-- 9. G10 (US-PRIV-04): the nightly deletion of an account removes the covers of its works with the secret key. A cover therefore lies in
--    the folder of its own work, as files and avatars do (work_files_path_ck, profiles_avatar_path_ck); the app writes nothing else.
update public.works set cover_path = null where split_part(cover_path, '/', 1) <> id::text;
alter table public.works add constraint works_cover_path_ck check (cover_path is null or split_part(cover_path, '/', 1) = id::text);

-- 10. G11 (P7 §0 item 15, docs/01 US-CERT-04): the certificate and the account of a student say the same hours. While a certificate is
--     valid the hours are corrected together with it («Исправить грамоту»), so adjust_hours refuses. The app asked before calling, which
--     two deputies at once could get past. All three functions hold the signup, so each sees what the others have done. Base body: Δ3.
create or replace function public.adjust_hours(p_signup_id uuid, p_hours numeric, p_note text)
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
  if exists (select 1 from public.certificates c where c.signup_id = v_s.id and c.status = 'issued') then
    raise exception 'invalid_transition' using errcode = 'P0001';        -- G11
  end if;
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
