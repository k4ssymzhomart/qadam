-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 06/14 · RLS, grants, views

-- 1. RLS on for every table in public and private, before any grant ------------------
do $$
declare r record;
begin
  for r in select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname in ('public', 'private') and c.relkind = 'r' loop
    execute format('alter table %I.%I enable row level security', r.nspname, r.relname);
  end loop;
end $$;

-- The secret key (service_role) bypasses RLS but still needs privileges (2026 Data API default).
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 2. Reference data: schools, partners, school_partners ------------------------------
grant select on public.schools, public.partners, public.school_partners to anon, authenticated;
grant insert, update, delete on public.schools, public.partners, public.school_partners to authenticated;

create policy schools_select on public.schools for select to anon, authenticated
  using (is_active or (select private.is_admin()));
create policy partners_select on public.partners for select to anon, authenticated
  using (is_active or (select private.is_admin()));
create policy school_partners_select on public.school_partners for select to anon, authenticated
  using (true);

do $$
declare t text;
begin
  foreach t in array array['schools', 'partners', 'school_partners'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_admin()))', t || '_insert_admin', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t || '_update_admin', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_admin()))', t || '_delete_admin', t);
  end loop;
end $$;

-- 3. profiles: the school-visible card ------------------------------------------------
grant select on public.profiles to authenticated;
grant update (display_name, avatar_preset, avatar_path, grade, locale, bio, skills, interests, staff_title)
  on public.profiles to authenticated;   -- role, school, verification, committee_visible: RPC only

create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select private.is_admin())
  or school_id = (select private.staff_school_id())                       -- staff: whole school (incl. pending)
  or (school_id = (select private.member_school_id())                     -- members: verified members only
      and ((role = 'student' and school_verified_at is not null)
        or (role in ('teacher', 'school_admin') and teacher_status = 'verified')))
  or (role = 'student' and committee_visible and school_verified_at is not null
      and (select private.is_committee()))                                 -- ROLE4 opt-in
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- 4. profile_private: PII + privacy settings (N6, N9) ----------------------------------
grant select on public.profile_private to authenticated;
grant update (first_name, last_name, patronymic, phone, birth_year, pseudonym, author_display_default,
              notification_prefs, guardian_name, guardian_contact)
  on public.profile_private to authenticated;   -- consent, campaign, deletion, email: RPC/trigger only

create policy profile_private_select on public.profile_private for select to authenticated using (
  user_id = (select auth.uid())
  or (select private.is_admin())
  or user_id in (select private.staff_visible_user_ids())
);
create policy profile_private_update_self on public.profile_private for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 5. Committee and coordinator grants --------------------------------------------------
grant select on public.committee_invites, public.committee_members, public.coordinator_grants to authenticated;

create policy committee_invites_select on public.committee_invites for select to authenticated
  using ((select private.is_admin()));
create policy committee_members_select on public.committee_members for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy coordinator_grants_select on public.coordinator_grants for select to authenticated using (
  user_id = (select auth.uid())
  or (select private.is_admin())
  or (scope = 'school' and school_id = (select private.staff_school_id()))
  or (scope = 'initiative' and initiative_id in (select i.id from public.initiatives i where i.school_id = (select private.staff_school_id())))
  or (scope = 'campaign' and campaign_id in (select c.id from public.campaigns c where c.school_id = (select private.staff_school_id())))
);

-- 6. Volunteering ---------------------------------------------------------------------------
grant select, delete on public.initiatives to authenticated;
grant insert (school_id, title, summary, description, format, visibility, starts_at, ends_at, signup_deadline, location,
              online_url, capacity, waitlist_enabled, hours_awarded, cover_path, tags, partner_ids)
  on public.initiatives to authenticated;
grant update (title, summary, description, format, visibility, starts_at, ends_at, signup_deadline, location,
              online_url, capacity, waitlist_enabled, hours_awarded, cover_path, tags, partner_ids)
  on public.initiatives to authenticated;

create policy initiatives_select on public.initiatives for select to authenticated using (
  -- Direct row predicates first: INSERT … RETURNING checks the new row before it exists, so the helper below
  -- (which reads this table) cannot see a creator's new draft (P1 platform fix, test 006).
  created_by = (select auth.uid())
  or school_id = (select private.staff_school_id())
  or (select private.is_admin())
  or id in (select private.coordinated_initiative_ids())                              -- organiser, staff, grants, admin
  or (school_id = (select private.member_school_id())
      and status in ('published', 'completed', 'cancelled') and visibility in ('school', 'public'))
  or (visibility = 'public' and status in ('published', 'completed'))
);
create policy initiatives_insert on public.initiatives for insert to authenticated with check (
  created_by = (select auth.uid()) and status = 'draft'
  and ((select private.is_admin()) or school_id = (select private.member_school_id()))
);
create policy initiatives_update on public.initiatives for update to authenticated
  using ((created_by = (select auth.uid()) and status in ('draft', 'pending_approval', 'published'))
         or school_id = (select private.staff_school_id()) or (select private.is_admin()))
  with check ((created_by = (select auth.uid()) and status in ('draft', 'pending_approval', 'published'))
         or school_id = (select private.staff_school_id()) or (select private.is_admin()));
create policy initiatives_delete on public.initiatives for delete to authenticated using (
  status = 'draft' and (created_by = (select auth.uid()) or school_id = (select private.staff_school_id())
                        or (select private.is_admin())));

grant select on public.initiative_signups, public.hours_ledger to authenticated;   -- writes: RPC only
create policy initiative_signups_select on public.initiative_signups for select to authenticated using (
  user_id = (select auth.uid()) or initiative_id in (select private.coordinated_initiative_ids()));
create policy hours_ledger_select on public.hours_ledger for select to authenticated using (
  user_id = (select auth.uid())
  or (select private.is_admin())
  or school_id = (select private.staff_school_id())
  or user_id in (select private.committee_visible_student_ids()));

-- 7. Hackathons and teams -------------------------------------------------------------------
grant select, delete on public.hackathons to authenticated;
grant insert (school_id, partner_id, title, summary, description, visibility, registration_opens_at, registration_closes_at,
              starts_at, ends_at, submission_deadline, min_team_size, max_team_size, max_teams, cover_path, tags)
  on public.hackathons to authenticated;
grant update (partner_id, title, summary, description, visibility, registration_opens_at, registration_closes_at,
              starts_at, ends_at, submission_deadline, min_team_size, max_team_size, max_teams, cover_path, tags)
  on public.hackathons to authenticated;

create policy hackathons_select on public.hackathons for select to authenticated using (
  (select private.is_admin())
  or school_id = (select private.staff_school_id())
  or (school_id = (select private.member_school_id()) and visibility in ('school', 'public'))
  or visibility = 'public');
create policy hackathons_insert on public.hackathons for insert to authenticated with check (
  (select private.is_admin()) or school_id = (select private.staff_school_id()));
create policy hackathons_update on public.hackathons for update to authenticated
  using ((select private.is_admin()) or school_id = (select private.staff_school_id()))
  with check ((select private.is_admin()) or school_id = (select private.staff_school_id()));
create policy hackathons_delete on public.hackathons for delete to authenticated using (
  status = 'announced' and ((select private.is_admin()) or school_id = (select private.staff_school_id())));

grant select, delete on public.teams to authenticated;
grant insert (name, description, is_recruiting, visibility) on public.teams to authenticated;
grant update (name, description, is_recruiting, visibility) on public.teams to authenticated;
create policy teams_select on public.teams for select to authenticated using (
  owner_id = (select auth.uid())         -- the owner is always a member; direct for INSERT … RETURNING (P1 platform fix, test 006)
  or id in (select private.my_team_ids())
  or (select private.is_admin())
  or school_id = (select private.staff_school_id())
  or (school_id = (select private.member_school_id()) and visibility in ('school', 'public')));
create policy teams_insert on public.teams for insert to authenticated with check (
  owner_id = (select auth.uid()) and (select private.is_student()) and school_id = (select private.member_school_id()));
create policy teams_update on public.teams for update to authenticated
  using (id in (select private.my_led_team_ids())) with check (id in (select private.my_led_team_ids()));
create policy teams_delete on public.teams for delete to authenticated using (
  owner_id = (select auth.uid()) or (select private.is_admin()));

grant select, delete on public.team_roles to authenticated;
grant insert (team_id, title, description, slots, is_open, sort_order) on public.team_roles to authenticated;
grant update (title, description, slots, is_open, sort_order) on public.team_roles to authenticated;
create policy team_roles_select on public.team_roles for select to authenticated using (
  team_id in (select t.id from public.teams t));                          -- inherits teams visibility
create policy team_roles_insert on public.team_roles for insert to authenticated with check (
  team_id in (select private.my_led_team_ids()));
create policy team_roles_update on public.team_roles for update to authenticated
  using (team_id in (select private.my_led_team_ids())) with check (team_id in (select private.my_led_team_ids()));
create policy team_roles_delete on public.team_roles for delete to authenticated using (
  team_id in (select private.my_led_team_ids()));

grant select, delete on public.team_members to authenticated;
grant update (team_role_id, role_title) on public.team_members to authenticated;   -- inserts: RPC/trigger only
create policy team_members_select on public.team_members for select to authenticated using (
  team_id in (select t.id from public.teams t));
create policy team_members_update on public.team_members for update to authenticated
  using (team_id in (select private.my_led_team_ids())) with check (team_id in (select private.my_led_team_ids()));
create policy team_members_delete on public.team_members for delete to authenticated using (
  user_id = (select auth.uid()) or team_id in (select private.my_led_team_ids()));

grant select on public.team_applications to authenticated;                         -- writes: RPC only
create policy team_applications_select on public.team_applications for select to authenticated using (
  applicant_id = (select auth.uid())
  or team_id in (select private.my_led_team_ids())
  or (select private.is_admin())
  or team_id in (select t.id from public.teams t where t.school_id = (select private.staff_school_id())));

grant select, delete on public.hackathon_teams to authenticated;                   -- insert/update: RPC only
create policy hackathon_teams_select on public.hackathon_teams for select to authenticated using (
  team_id in (select t.id from public.teams t)
  or hackathon_id in (select h.id from public.hackathons h
                      where h.school_id in ((select private.member_school_id()), (select private.staff_school_id())))
  or (select private.is_admin()));
create policy hackathon_teams_delete on public.hackathon_teams for delete to authenticated using (
  team_id in (select private.my_led_team_ids())
  and hackathon_id in (select h.id from public.hackathons h where h.status = 'registration_open'));

-- 8. Works ------------------------------------------------------------------------------------
-- Schoolmates and guests never read this table directly: they use school_works / get_work / showcase_* (masked author).
grant select, delete on public.works to authenticated;
grant insert (type, title, summary, body, subject, tags, links, visibility, author_display, cover_path, team_id, hackathon_id)
  on public.works to authenticated;
grant update (type, title, summary, body, subject, tags, links, visibility, author_display, cover_path, team_id, hackathon_id)
  on public.works to authenticated;

create policy works_select on public.works for select to authenticated using (
  author_id = (select auth.uid())
  or team_id in (select private.my_team_ids())
  or (select private.is_admin())
  or (school_id = (select private.staff_school_id()) and status <> 'draft')
  or (status = 'reviewed' and not is_hidden and visibility in ('school', 'public')
      and author_id in (select private.committee_visible_student_ids())));
create policy works_insert on public.works for insert to authenticated with check (
  author_id = (select auth.uid()) and status = 'draft' and (select private.is_student())
  and (team_id is null or team_id in (select private.my_team_ids())));
create policy works_update on public.works for update to authenticated
  using ((author_id = (select auth.uid()) or team_id in (select private.my_team_ids()))
         and status in ('draft', 'needs_revision'))
  with check ((author_id = (select auth.uid()) or team_id in (select private.my_team_ids()))
         and status in ('draft', 'needs_revision')
         and (team_id is null or team_id in (select private.my_team_ids())));
create policy works_delete on public.works for delete to authenticated using (
  author_id = (select auth.uid()) or (select private.is_admin()));

grant select, delete on public.work_files to authenticated;
grant insert (work_id, storage_path, file_name, mime_type, size_bytes, sort_order) on public.work_files to authenticated;
grant update (file_name, sort_order) on public.work_files to authenticated;
create policy work_files_select on public.work_files for select to authenticated using (
  work_id in (select w.id from public.works w));                                   -- privileged readers only (works RLS)
create policy work_files_insert on public.work_files for insert to authenticated with check (
  private.can_edit_work(work_id));
create policy work_files_update on public.work_files for update to authenticated
  using (private.can_edit_work(work_id)) with check (private.can_edit_work(work_id));
create policy work_files_delete on public.work_files for delete to authenticated using (
  private.can_edit_work(work_id) or (select private.is_admin()));

grant select on public.work_reviews to authenticated;                              -- writes: review_work() only
create policy work_reviews_select on public.work_reviews for select to authenticated using (
  work_id in (select w.id from public.works w
              where w.author_id = (select auth.uid())
                 or w.team_id in (select private.my_team_ids())
                 or w.school_id = (select private.staff_school_id()))
  or (select private.is_admin()));

-- 9. Certificates -------------------------------------------------------------------------------
grant select on public.certificates to authenticated;                               -- writes: RPC only
create policy certificates_select on public.certificates for select to authenticated using (
  recipient_id = (select auth.uid())
  or (select private.is_admin())
  or school_id = (select private.staff_school_id())
  or (status = 'issued' and recipient_id in (select private.committee_visible_student_ids())));

-- 10. Notifications and Telegram -------------------------------------------------------------------
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

grant select, delete on public.telegram_links to authenticated;                    -- insert: bot RPC (service role)
create policy telegram_links_select on public.telegram_links for select to authenticated using (user_id = (select auth.uid()));
create policy telegram_links_delete on public.telegram_links for delete to authenticated using (user_id = (select auth.uid()));
-- telegram_link_tokens: no grants, no policies (RPC only).

-- 11. Launch module -----------------------------------------------------------------------------------
grant select on public.campaigns to anon, authenticated;
grant insert (slug, school_id, title, description, prize_label, status, registration_starts_at, registration_ends_at,
              redeem_starts_at, redeem_ends_at, max_coupons, eligible_roles, require_telegram)
  on public.campaigns to authenticated;
grant update (title, description, prize_label, status, registration_starts_at, registration_ends_at,
              redeem_starts_at, redeem_ends_at, max_coupons, eligible_roles, require_telegram)
  on public.campaigns to authenticated;
create policy campaigns_select on public.campaigns for select to anon, authenticated using (
  status <> 'draft' or (select private.is_admin()) or school_id = (select private.school_admin_school_id()));
create policy campaigns_insert on public.campaigns for insert to authenticated with check (
  (select private.is_admin()) or school_id = (select private.school_admin_school_id()));
create policy campaigns_update on public.campaigns for update to authenticated
  using ((select private.is_admin()) or school_id = (select private.school_admin_school_id()))
  with check ((select private.is_admin()) or school_id = (select private.school_admin_school_id()));

grant select on public.coupons, public.coupon_scans to authenticated;              -- writes: RPC only
create policy coupons_select on public.coupons for select to authenticated using (
  user_id = (select auth.uid()) or (select private.is_admin()));                  -- tokens never shown to staff UIs
create policy coupon_scans_select on public.coupon_scans for select to authenticated using (
  scanned_by = (select auth.uid())
  or (select private.is_admin())
  or campaign_id in (select c.id from public.campaigns c where c.school_id = (select private.school_admin_school_id())));

-- 12. Committee shortlists, reports, audit --------------------------------------------------------------
grant select, delete on public.shortlists to authenticated;
grant insert (student_id, note) on public.shortlists to authenticated;
grant update (note) on public.shortlists to authenticated;
create policy shortlists_select on public.shortlists for select to authenticated using (
  owner_id = (select auth.uid()) and (select private.is_committee()));
create policy shortlists_insert on public.shortlists for insert to authenticated with check (
  owner_id = (select auth.uid()) and student_id in (select private.committee_visible_student_ids()));
create policy shortlists_update on public.shortlists for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy shortlists_delete on public.shortlists for delete to authenticated using (owner_id = (select auth.uid()));

grant select on public.reports to authenticated;
grant insert (target_type, target_id, reason, details) on public.reports to authenticated;
grant update (status, resolution_note) on public.reports to authenticated;
create policy reports_select on public.reports for select to authenticated using (
  reporter_id = (select auth.uid()) or school_id = (select private.staff_school_id()) or (select private.is_admin()));
create policy reports_insert on public.reports for insert to authenticated with check (
  reporter_id = (select auth.uid()) and status = 'open');
create policy reports_update on public.reports for update to authenticated
  using (school_id = (select private.staff_school_id()) or (select private.is_admin()))
  with check (school_id = (select private.staff_school_id()) or (select private.is_admin()));

grant select on public.audit_log to authenticated;                                 -- append-only via private.audit()
create policy audit_log_select on public.audit_log for select to authenticated using (
  (select private.is_admin()) or school_id = (select private.school_admin_school_id()));
-- activity_days: no grants, no policies (touch_activity / stats RPCs only).

-- 13. Security-invoker views (they never widen access) ------------------------------------------------
create view public.initiative_feed with (security_invoker = true) as
select i.id, i.school_id, i.title, i.summary, i.format, i.status, i.visibility, i.starts_at, i.ends_at, i.signup_deadline,
       i.location, i.capacity, i.registered_count, i.waitlist_count, i.hours_awarded, i.cover_path, i.tags,
       i.organizer_label, i.proposed_by_student,
       case when i.capacity is null then null else greatest(i.capacity - i.registered_count, 0) end as spots_left,
       (i.capacity is not null and i.registered_count >= i.capacity) as is_full,
       s.status as my_signup_status
from public.initiatives i
left join public.initiative_signups s on s.initiative_id = i.id and s.user_id = (select auth.uid());

create view public.hours_totals with (security_invoker = true) as
select h.user_id, sum(h.hours)::numeric(7,1) as total_hours,
       count(*) filter (where h.kind = 'initiative') as confirmed_events, max(h.created_at) as last_entry_at
from public.hours_ledger h
group by h.user_id;

create view public.team_calls with (security_invoker = true) as
select t.id, t.school_id, t.owner_id, t.name, t.description, t.hackathon_id, t.created_at,
       count(r.id) filter (where r.is_open and r.filled_count < r.slots) as open_roles,
       coalesce(array_agg(r.title order by r.sort_order) filter (where r.is_open and r.filled_count < r.slots), '{}') as open_role_titles
from public.teams t
left join public.team_roles r on r.team_id = t.id
where t.is_recruiting
group by t.id;

grant select on public.initiative_feed, public.hours_totals, public.team_calls to authenticated;
