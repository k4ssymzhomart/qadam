-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 05/14 · triggers and the status-transition table

-- updated_at ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['schools', 'partners', 'profiles', 'profile_private', 'committee_members', 'initiatives',
    'initiative_signups', 'hackathons', 'teams', 'team_roles', 'team_applications', 'works', 'hackathon_teams',
    'certificates', 'campaigns', 'coupons', 'shortlists', 'reports'] loop
    execute format('create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
                   t || '_updated_at', t);
  end loop;
end $$;

-- auth.users -> profiles (+ L1 fast path, + L2 coupon on confirmation) ----------------
create or replace function private.try_issue_signup_coupon(p_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_campaign uuid;
begin
  select pp.signup_campaign_id into v_campaign from public.profile_private pp where pp.user_id = p_user_id;
  if v_campaign is not null then
    perform private.issue_coupon(p_user_id, v_campaign);
  end if;
exception when others then
  -- Never block an auth flow; /me/coupon retries through issue_launch_coupon().
  raise warning 'try_issue_signup_coupon(%): %', p_user_id, sqlerrm;
end $$;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_full text := nullif(btrim(coalesce(v_meta ->> 'full_name', v_meta ->> 'name', '')), '');
  v_first text := left(nullif(btrim(coalesce(v_meta ->> 'first_name', v_meta ->> 'given_name',
                    split_part(coalesce(v_full, ''), ' ', 1))), ''), 60);
  v_last text := left(nullif(btrim(coalesce(v_meta ->> 'last_name', v_meta ->> 'family_name',
                    case when v_full like '% %' then regexp_replace(v_full, '^\S+\s+', '') end)), ''), 60);
  v_locale text := case when v_meta ->> 'locale' in ('ru', 'kk', 'en') then v_meta ->> 'locale' else 'ru' end;
  v_campaign public.campaigns;
  v_grade int;
begin
  -- Names come from the form or the OAuth profile, never from the e-mail address (N9 minimisation).
  insert into public.profiles (id, display_name, locale)
  values (new.id, private.student_display_name(v_first, v_last), v_locale)
  on conflict (id) do nothing;

  for i in 1..5 loop
    begin
      insert into public.profile_private (user_id, email, first_name, last_name, pseudonym)
      values (new.id, new.email, v_first, v_last, 'qadam-' || lower(private.random_base32(5)))
      on conflict (user_id) do nothing;
      exit;
    exception when unique_violation then null;  -- pseudonym collision: try another one
    end;
  end loop;

  -- L1: the /go/[slug] form sends {first_name, last_name, grade, campaign, accept_terms, locale} as user metadata.
  begin
    if v_meta ? 'campaign' and (v_meta ->> 'accept_terms') = 'true' then
      select c.* into v_campaign from public.campaigns c
      where c.slug = v_meta ->> 'campaign' and c.status = 'live'
        and (c.registration_starts_at is null or c.registration_starts_at <= now())
        and (c.registration_ends_at is null or c.registration_ends_at > now());
      if found then
        v_grade := case when (v_meta ->> 'grade') ~ '^[0-9]{1,2}$' then (v_meta ->> 'grade')::int end;
        update public.profiles set
          school_id = v_campaign.school_id, school_verified_at = now(), school_verified_via = 'campaign',
          grade = case when v_grade between 1 and 12 then v_grade end,
          onboarded_at = case when v_grade between 1 and 12 and v_first is not null then now() end
        where id = new.id;
        update public.profile_private set signup_campaign_id = v_campaign.id, terms_accepted_at = now()
        where user_id = new.id;
        if new.email_confirmed_at is not null then perform private.try_issue_signup_coupon(new.id); end if;
      end if;
    end if;
  exception when others then
    raise warning 'handle_new_user launch path for %: %', new.id, sqlerrm;
  end;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.handle_auth_user_updated()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profile_private set email = new.email where user_id = new.id;
  end if;
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    perform private.try_issue_signup_coupon(new.id);   -- L2: coupon right after account confirmation
  end if;
  return new;
end $$;

create trigger on_auth_user_updated after update of email, email_confirmed_at on auth.users
  for each row execute function private.handle_auth_user_updated();

-- profiles -----------------------------------------------------------------------------
create or replace function private.profiles_before_write()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
begin
  new.display_name := btrim(new.display_name);
  new.skills := private.normalize_tags(new.skills);
  new.interests := private.normalize_tags(new.interests);
  if tg_op = 'UPDATE' and current_user = 'authenticated' and old.role = 'student'
     and new.display_name is distinct from old.display_name then
    raise exception 'display_name_is_derived' using errcode = '42501',
      hint = 'Students edit their legal name in profile_private or publish under a pseudonym.';
  end if;
  return new;
end $$;
create trigger profiles_before_write before insert or update on public.profiles
  for each row execute function private.profiles_before_write();

create or replace function private.profiles_after_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.display_name is distinct from old.display_name or new.staff_title is distinct from old.staff_title then
    update public.works w set author_label = private.compute_author_label(w.author_id, w.author_display)
    where w.author_id = new.id and w.author_display = 'name';
    update public.initiatives i set organizer_label = private.compute_organizer_label(i.created_by)
    where i.created_by = new.id;
  end if;
  if old.committee_visible and not new.committee_visible then
    delete from public.shortlists s where s.student_id = new.id;   -- consent withdrawn: forget shortlists
  end if;
  return null;
end $$;
create trigger profiles_after_update after update on public.profiles
  for each row execute function private.profiles_after_update();

-- profile_private ----------------------------------------------------------------------
create or replace function private.profile_private_before_write()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
begin
  new.first_name := nullif(btrim(new.first_name), '');
  new.last_name := nullif(btrim(new.last_name), '');
  new.patronymic := nullif(btrim(new.patronymic), '');
  new.pseudonym := nullif(btrim(new.pseudonym), '');
  if tg_op = 'UPDATE' and current_user = 'authenticated'
     and old.birth_year is not null and new.birth_year is distinct from old.birth_year then
    raise exception 'birth_year_locked' using errcode = '42501', hint = 'A teacher of your school can correct it.';
  end if;
  return new;
end $$;
create trigger profile_private_before_write before insert or update on public.profile_private
  for each row execute function private.profile_private_before_write();

create or replace function private.profile_private_after_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.first_name is distinct from old.first_name or new.last_name is distinct from old.last_name then
    update public.profiles p set display_name = private.student_display_name(new.first_name, new.last_name)
    where p.id = new.user_id and p.role = 'student';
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
create trigger profile_private_after_write after insert or update on public.profile_private
  for each row execute function private.profile_private_after_write();

-- initiatives ---------------------------------------------------------------------------
create or replace function private.initiatives_before_write()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
declare v_role public.app_role;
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
  elsif tg_op = 'INSERT' and new.organizer_label is null then
    new.organizer_label := private.compute_organizer_label(new.created_by);
  end if;
  return new;
end $$;
create trigger initiatives_before_write before insert or update on public.initiatives
  for each row execute function private.initiatives_before_write();

create or replace function private.initiatives_after_capacity()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin perform private.promote_waitlist(new.id); return null; end $$;
create trigger initiatives_after_capacity after update of capacity on public.initiatives
  for each row when (new.capacity is distinct from old.capacity)
  execute function private.initiatives_after_capacity();

-- Counters kept exact by recount (small sets; the joining RPC already holds the initiative row lock).
create or replace function private.signups_recount()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if tg_op = 'DELETE' then v_id := old.initiative_id; else v_id := new.initiative_id; end if;
  update public.initiatives i set
    registered_count = (select count(*) from public.initiative_signups s
                        where s.initiative_id = v_id and s.status in ('registered', 'attended', 'no_show')),
    waitlist_count = (select count(*) from public.initiative_signups s where s.initiative_id = v_id and s.status = 'waitlisted')
  where i.id = v_id;
  return null;
end $$;
create trigger initiative_signups_recount after insert or delete or update of status on public.initiative_signups
  for each row execute function private.signups_recount();

-- works -----------------------------------------------------------------------------------
create or replace function private.works_before_write()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
begin
  new.tags := private.normalize_tags(new.tags);
  if current_user = 'authenticated' and tg_op = 'INSERT' then
    new.author_id := (select auth.uid());
    new.school_id := private.member_school_id();
    if new.school_id is null then raise exception 'not_a_verified_student' using errcode = '42501'; end if;
  end if;
  if tg_op = 'INSERT' and new.author_display is null then
    new.author_display := coalesce((select pp.author_display_default from public.profile_private pp
                                    where pp.user_id = new.author_id), 'pseudonym');
  end if;
  if tg_op = 'INSERT' or new.author_display is distinct from old.author_display
     or new.author_id is distinct from old.author_id then
    new.author_label := private.compute_author_label(new.author_id, new.author_display);
  end if;
  return new;
end $$;
create trigger works_before_write before insert or update on public.works
  for each row execute function private.works_before_write();

-- teams -----------------------------------------------------------------------------------
create or replace function private.teams_before_insert()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
begin
  if current_user = 'authenticated' then
    new.owner_id := (select auth.uid());
    new.school_id := private.member_school_id();
    if new.school_id is null then raise exception 'not_a_verified_member' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
create trigger teams_before_insert before insert on public.teams
  for each row execute function private.teams_before_insert();

create or replace function private.teams_after_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.team_members (team_id, user_id, is_lead, role_title)
  values (new.id, new.owner_id, true, 'lead')
  on conflict (team_id, user_id) do update set is_lead = true;
  return null;
end $$;
create trigger teams_after_insert after insert on public.teams
  for each row execute function private.teams_after_insert();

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
    return old;
  end if;
  select ht.hackathon_id, h.max_team_size into v_hackathon, v_max
  from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
  where ht.team_id = new.team_id;
  if v_hackathon is not null then
    if exists (select 1 from public.team_members tm join public.hackathon_teams ht on ht.team_id = tm.team_id
               where ht.hackathon_id = v_hackathon and tm.user_id = new.user_id and tm.team_id <> new.team_id) then
      raise exception 'already_in_another_team_for_hackathon' using errcode = 'P0001';
    end if;
    select count(*) into v_size from public.team_members tm where tm.team_id = new.team_id;
    if v_size >= v_max then raise exception 'team_full' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
create trigger team_members_guard_insert before insert on public.team_members
  for each row execute function private.team_members_guard();
create trigger team_members_guard_delete before delete on public.team_members
  for each row execute function private.team_members_guard();

-- work_files: per-work and per-user quotas (Free storage quota is 1 GB) ---------------------
create or replace function private.work_files_before_insert()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
declare u record;
begin
  if current_user = 'authenticated' then new.uploaded_by := (select auth.uid()); end if;
  select * into u from private.work_file_usage(new.work_id, new.uploaded_by);
  if u.files_on_work >= 20 then raise exception 'too_many_files' using errcode = 'P0001'; end if;
  if new.uploaded_by is not null and u.bytes_by_uploader + new.size_bytes > 104857600 then
    raise exception 'storage_quota_exceeded' using errcode = 'P0001', hint = '100 MB per student';
  end if;
  return new;
end $$;
create trigger work_files_before_insert before insert on public.work_files
  for each row execute function private.work_files_before_insert();

-- hackathons ------------------------------------------------------------------------------
create or replace function private.hackathons_before_write()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose
as $$
begin
  new.tags := private.normalize_tags(new.tags);
  if current_user = 'authenticated' and tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    if not private.is_admin() then new.school_id := private.staff_school_id(); end if;
  end if;
  return new;
end $$;
create trigger hackathons_before_write before insert or update on public.hackathons
  for each row execute function private.hackathons_before_write();

create or replace function private.hackathon_teams_after_delete()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.teams set hackathon_id = null where id = old.team_id and hackathon_id = old.hackathon_id;
  return null;
end $$;
create trigger hackathon_teams_after_delete after delete on public.hackathon_teams
  for each row execute function private.hackathon_teams_after_delete();

-- reports and shortlists ------------------------------------------------------------------
create or replace function private.reports_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.reporter_id := coalesce((select auth.uid()), new.reporter_id);
    new.school_id := case new.target_type
      when 'work' then (select w.school_id from public.works w where w.id = new.target_id)
      when 'initiative' then (select i.school_id from public.initiatives i where i.id = new.target_id)
      when 'team' then (select t.school_id from public.teams t where t.id = new.target_id)
      when 'hackathon' then (select h.school_id from public.hackathons h where h.id = new.target_id)
      when 'profile' then (select p.school_id from public.profiles p where p.id = new.target_id) end;
  elsif new.status is distinct from old.status and new.status in ('resolved', 'dismissed') then
    new.resolved_by := (select auth.uid());
    new.resolved_at := now();
  end if;
  return new;
end $$;
create trigger reports_before_write before insert or update on public.reports
  for each row execute function private.reports_before_write();

create or replace function private.shortlists_before_insert()
returns trigger language plpgsql set search_path = ''
as $$ begin new.owner_id := coalesce((select auth.uid()), new.owner_id); return new; end $$;
create trigger shortlists_before_insert before insert on public.shortlists
  for each row execute function private.shortlists_before_insert();

-- Status machines (§7): allowed transitions + one generic AFTER UPDATE guard ----------------
insert into private.status_transitions (machine, from_status, to_status, allowed_actors) values
  ('work', 'draft', 'submitted', 'author or team member · submit_work'),
  ('work', 'submitted', 'draft', 'author or team member · withdraw_work'),
  ('work', 'submitted', 'needs_revision', 'verified staff of the school · review_work'),
  ('work', 'submitted', 'reviewed', 'verified staff of the school · review_work'),
  ('work', 'needs_revision', 'submitted', 'author or team member · submit_work'),
  ('work', 'reviewed', 'needs_revision', 'verified staff of the school · review_work (reopen)'),
  ('signup', 'registered', 'cancelled', 'self · leave_initiative'),
  ('signup', 'registered', 'attended', 'coordinator of the initiative · mark_attendance'),
  ('signup', 'registered', 'no_show', 'coordinator of the initiative · mark_attendance'),
  ('signup', 'waitlisted', 'registered', 'system · promote_waitlist'),
  ('signup', 'waitlisted', 'cancelled', 'self · leave_initiative'),
  ('signup', 'cancelled', 'registered', 'self · join_initiative'),
  ('signup', 'cancelled', 'waitlisted', 'self · join_initiative'),
  ('signup', 'attended', 'no_show', 'coordinator · mark_attendance (before confirmation)'),
  ('signup', 'no_show', 'attended', 'coordinator · mark_attendance (before confirmation)'),
  ('application', 'pending', 'accepted', 'team lead · decide_application'),
  ('application', 'pending', 'declined', 'team lead · decide_application'),
  ('application', 'pending', 'withdrawn', 'applicant · withdraw_application'),
  ('coupon', 'active', 'redeemed', 'coordinator in campaign scope (not the holder) · redeem_coupon'),
  ('coupon', 'active', 'void', 'school_admin or admin · void_coupon'),
  ('coupon', 'void', 'active', 'admin · void_coupon (reinstate)'),
  ('certificate', 'issued', 'revoked', 'issuer, school_admin or admin · revoke_certificate; system on account deletion'),
  ('certificate', 'revoked', 'issued', 'school_admin or admin · revoke_certificate (reinstate)'),
  ('teacher', 'none', 'pending', 'self · complete_onboarding'),
  ('teacher', 'pending', 'verified', 'school_admin of the school or admin · set_teacher_status'),
  ('teacher', 'pending', 'rejected', 'school_admin of the school or admin · set_teacher_status'),
  ('teacher', 'rejected', 'pending', 'self · reapply_teacher'),
  ('teacher', 'verified', 'revoked', 'school_admin of the school or admin · set_teacher_status'),
  ('teacher', 'revoked', 'verified', 'school_admin of the school or admin · set_teacher_status'),
  ('initiative', 'draft', 'pending_approval', 'student organiser · set_initiative_status'),
  ('initiative', 'draft', 'published', 'verified staff of the school · set_initiative_status'),
  ('initiative', 'draft', 'cancelled', 'organiser or staff · set_initiative_status'),
  ('initiative', 'pending_approval', 'published', 'verified staff of the school (approval) · set_initiative_status'),
  ('initiative', 'pending_approval', 'draft', 'organiser (withdraw) or staff (return) · set_initiative_status'),
  ('initiative', 'pending_approval', 'cancelled', 'organiser or staff · set_initiative_status'),
  ('initiative', 'published', 'cancelled', 'organiser or staff · set_initiative_status'),
  ('initiative', 'published', 'completed', 'organiser or staff, after ends_at · set_initiative_status'),
  ('hackathon', 'announced', 'registration_open', 'staff of the school · set_hackathon_status'),
  ('hackathon', 'registration_open', 'in_progress', 'staff of the school · set_hackathon_status'),
  ('hackathon', 'in_progress', 'judging', 'staff of the school · set_hackathon_status'),
  ('hackathon', 'judging', 'finished', 'staff of the school · set_hackathon_status'),
  ('campaign', 'draft', 'live', 'school_admin of the school or admin · direct update'),
  ('campaign', 'live', 'closed', 'school_admin of the school or admin · direct update'),
  ('campaign', 'closed', 'live', 'admin · direct update (reopen)');

create or replace function private.enforce_status_transition()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_old text := to_jsonb(old) ->> tg_argv[1];
  v_new text := to_jsonb(new) ->> tg_argv[1];
begin
  if v_old is distinct from v_new and not exists (
      select 1 from private.status_transitions t
      where t.machine = tg_argv[0] and t.from_status = v_old and t.to_status = v_new) then
    raise exception 'invalid_transition' using errcode = 'P0001', detail = format('%s: %s -> %s', tg_argv[0], v_old, v_new);
  end if;
  return null;
end $$;

create trigger works_status_transition after update of status on public.works
  for each row execute function private.enforce_status_transition('work', 'status');
create trigger signups_status_transition after update of status on public.initiative_signups
  for each row execute function private.enforce_status_transition('signup', 'status');
create trigger applications_status_transition after update of status on public.team_applications
  for each row execute function private.enforce_status_transition('application', 'status');
create trigger coupons_status_transition after update of status on public.coupons
  for each row execute function private.enforce_status_transition('coupon', 'status');
create trigger certificates_status_transition after update of status on public.certificates
  for each row execute function private.enforce_status_transition('certificate', 'status');
create trigger profiles_teacher_status_transition after update of teacher_status on public.profiles
  for each row execute function private.enforce_status_transition('teacher', 'teacher_status');
create trigger initiatives_status_transition after update of status on public.initiatives
  for each row execute function private.enforce_status_transition('initiative', 'status');
create trigger hackathons_status_transition after update of status on public.hackathons
  for each row execute function private.enforce_status_transition('hackathon', 'status');
create trigger campaigns_status_transition after update of status on public.campaigns
  for each row execute function private.enforce_status_transition('campaign', 'status');
