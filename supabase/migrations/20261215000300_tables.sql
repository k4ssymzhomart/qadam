-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 03/14 · tables (RLS is enabled in 0600, before any grant)

-- Schools and partners ------------------------------------------------------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name_ru text not null check (char_length(name_ru) between 2 and 160),
  name_kk text check (char_length(name_kk) <= 160),
  name_en text check (char_length(name_en) <= 160),
  city text check (char_length(city) <= 80),
  email_domains text[] not null default '{}',              -- verified e-mails on these domains auto-verify students
  require_guardian_consent boolean not null default true,  -- minors need recorded consent before committee opt-in
  allow_public_indexing boolean not null default false,    -- N6: showcase stays noindex unless the school opts in
  allow_student_photos boolean not null default false,     -- N9: students use illustrated avatars by default
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table private.school_secrets (
  school_id uuid primary key references public.schools (id) on delete cascade,
  join_code_hash text not null,                            -- sha256 of the current student join code
  rotated_at timestamptz not null default now()
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name_ru text not null check (char_length(name_ru) between 2 and 160),
  name_kk text check (char_length(name_kk) <= 160),
  name_en text check (char_length(name_en) <= 160),
  kind text not null default 'company' check (kind in ('school', 'company', 'sports_club', 'venue', 'other')),
  logo_path text check (char_length(logo_path) <= 200),     -- partner-assets bucket, PNG/JPEG (pdf-lib embeds PNG/JPG)
  seal_path text check (char_length(seal_path) <= 200),
  website_url text check (website_url ~ '^https://'),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.school_partners (
  school_id uuid not null references public.schools (id) on delete cascade,
  partner_id uuid not null references public.partners (id) on delete cascade,
  on_certificates boolean not null default true,
  sort_order int not null default 0,
  primary key (school_id, partner_id)
);
create index school_partners_partner_idx on public.school_partners (partner_id);

-- People ----------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'student',
  school_id uuid references public.schools (id) on delete set null,
  school_verified_at timestamptz,
  school_verified_via text check (school_verified_via in ('join_code', 'campaign', 'email_domain', 'staff')),
  teacher_status public.teacher_status not null default 'none',
  teacher_status_changed_at timestamptz,
  staff_title text check (char_length(staff_title) <= 80),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),  -- students: derived "Аружан С."
  avatar_preset text check (avatar_preset ~ '^[a-z0-9-]{1,40}$'),
  avatar_path text check (char_length(avatar_path) <= 200),
  grade smallint check (grade between 1 and 12),
  locale text not null default 'ru' check (locale in ('ru', 'kk', 'en')),
  bio text check (char_length(bio) <= 280),
  skills text[] not null default '{}' check (cardinality(skills) <= 15),
  interests text[] not null default '{}' check (cardinality(interests) <= 15),
  committee_visible boolean not null default false,       -- ROLE4 opt-in, only via set_committee_visibility()
  onboarded_at timestamptz,
  last_active_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(display_name, '')), 'A')
    || setweight(to_tsvector('simple'::regconfig, private.text_array_to_text(skills)), 'B')
    || setweight(to_tsvector('simple'::regconfig, private.text_array_to_text(interests)), 'B')
    || setweight(to_tsvector('simple'::regconfig, coalesce(bio, '')), 'D')
  ) stored,
  constraint profiles_teacher_status_ck check (role in ('teacher', 'school_admin') or teacher_status = 'none'),
  constraint profiles_school_admin_ck check (role <> 'school_admin' or (teacher_status = 'verified' and school_id is not null)),
  constraint profiles_committee_visible_ck check (not committee_visible or role = 'student'),
  constraint profiles_avatar_path_ck check (avatar_path is null or split_part(avatar_path, '/', 1) = id::text),
  constraint profiles_school_verified_ck check ((school_verified_at is null) = (school_verified_via is null))
);
create index profiles_school_role_idx on public.profiles (school_id, role);
create index profiles_committee_idx on public.profiles (school_id) where committee_visible;
create index profiles_search_idx on public.profiles using gin (search_tsv);
create index profiles_display_name_trgm_idx on public.profiles using gin (display_name extensions.gin_trgm_ops);
create index profiles_skills_idx on public.profiles using gin (skills);
create index profiles_interests_idx on public.profiles using gin (interests);

create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  first_name text check (char_length(btrim(first_name)) between 1 and 60),
  last_name text check (char_length(btrim(last_name)) between 1 and 60),
  patronymic text check (char_length(patronymic) <= 60),
  full_name text generated always as (                      -- official order on certificates: Фамилия Имя Отчество
    nullif(btrim(coalesce(last_name, '') || ' ' || coalesce(first_name, '') || ' ' || coalesce(patronymic, '')), '')
  ) stored,
  email text check (char_length(email) <= 254),           -- mirror of auth.users.email (trigger)
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  birth_year smallint check (birth_year between 1940 and 2100),
  pseudonym text check (char_length(btrim(pseudonym)) between 2 and 32 and pseudonym !~ '[@<>/\\]'),
  author_display_default public.author_display not null default 'pseudonym',   -- N5 default for minors
  notification_prefs jsonb not null default '{"telegram": true, "telegram_muted": []}'::jsonb
    check (jsonb_typeof(notification_prefs) = 'object'),
  guardian_name text check (char_length(guardian_name) <= 120),
  guardian_contact text check (char_length(guardian_contact) <= 120),
  guardian_consent_at timestamptz,
  guardian_consent_method text check (guardian_consent_method in ('school_form', 'parent_online', 'adult_self')),
  guardian_consent_recorded_by uuid references public.profiles (id) on delete set null,
  signup_campaign_id uuid,                                 -- FK added after campaigns
  terms_accepted_at timestamptz,
  privacy_version text check (char_length(privacy_version) <= 20),
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_private_consent_ck check ((guardian_consent_at is null) = (guardian_consent_method is null))
);
create unique index profile_private_pseudonym_uq on public.profile_private (lower(pseudonym)) where pseudonym is not null;

create table public.committee_invites (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,                          -- sha256 of "KOM-XXXX-XXXX"; plaintext shown once
  code_hint text not null check (char_length(code_hint) = 4),
  institution_name text not null check (char_length(institution_name) between 2 and 160),
  created_by uuid references public.profiles (id) on delete set null,
  max_uses int not null default 1 check (max_uses between 1 and 100),
  used_count int not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint committee_invites_uses_ck check (used_count between 0 and max_uses)
);

create table public.committee_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  invite_id uuid references public.committee_invites (id) on delete set null,
  institution_name text not null check (char_length(institution_name) between 2 and 160),
  position text check (char_length(position) <= 120),
  verified_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Volunteering ----------------------------------------------------------------
create table public.initiatives (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null,
  proposed_by_student boolean not null default false,
  organizer_label text check (char_length(organizer_label) <= 160),   -- public snapshot, respects author_display_default
  title text not null check (char_length(btrim(title)) between 3 and 120),
  summary text check (char_length(summary) <= 280),
  description text check (char_length(description) <= 5000),
  format public.initiative_format not null default 'offline',
  status public.initiative_status not null default 'draft',
  visibility public.visibility not null default 'school',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  signup_deadline timestamptz,
  location text check (char_length(location) <= 200),
  online_url text check (online_url ~ '^https://'),
  capacity int check (capacity between 1 and 5000),          -- null = unlimited
  waitlist_enabled boolean not null default true,
  hours_awarded numeric(4,1) not null default 0 check (hours_awarded between 0 and 24),
  cover_path text check (char_length(cover_path) <= 200),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  partner_ids uuid[] not null default '{}' check (cardinality(partner_ids) <= 6),
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  registered_count int not null default 0 check (registered_count >= 0),  -- maintained by trigger
  waitlist_count int not null default 0 check (waitlist_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A')
    || setweight(to_tsvector('simple'::regconfig, private.text_array_to_text(tags)), 'B')
    || setweight(to_tsvector('simple'::regconfig, coalesce(summary, '')), 'C')
    || setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'D')
  ) stored,
  constraint initiatives_time_ck check (ends_at > starts_at),
  constraint initiatives_deadline_ck check (signup_deadline is null or signup_deadline <= ends_at),
  constraint initiatives_capacity_ck check (capacity is null or registered_count <= capacity)
);
create index initiatives_feed_idx on public.initiatives (school_id, status, starts_at);
create index initiatives_public_idx on public.initiatives (starts_at) where status in ('published', 'completed') and visibility = 'public';
create index initiatives_created_by_idx on public.initiatives (created_by);
create index initiatives_search_idx on public.initiatives using gin (search_tsv);
create index initiatives_title_trgm_idx on public.initiatives using gin (title extensions.gin_trgm_ops);
create index initiatives_tags_idx on public.initiatives using gin (tags);

create table public.initiative_signups (
  id uuid primary key default gen_random_uuid(),
  initiative_id uuid not null references public.initiatives (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.signup_status not null,
  registered_at timestamptz not null default now(),          -- last (re)join; waitlist order key
  status_changed_at timestamptz not null default now(),
  attended_at timestamptz,
  attendance_method text check (attendance_method in ('manual', 'qr', 'walk_in')),
  attendance_marked_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,                                  -- staff confirmation -> hours + certificate
  confirmed_by uuid references public.profiles (id) on delete set null,
  hours numeric(4,1) check (hours between 0 and 24),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint initiative_signups_uq unique (initiative_id, user_id),   -- one-click join is idempotent
  constraint signups_attended_ck check ((status = 'attended') = (attended_at is not null)),
  constraint signups_confirmed_ck check (confirmed_at is null or status = 'attended')
);
create index initiative_signups_user_idx on public.initiative_signups (user_id, status);
create index initiative_signups_queue_idx on public.initiative_signups (initiative_id, status, registered_at);

create table public.hours_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  school_id uuid references public.schools (id) on delete set null,
  initiative_id uuid references public.initiatives (id) on delete set null,
  signup_id uuid unique references public.initiative_signups (id) on delete set null,   -- idempotency
  hours numeric(4,1) not null check (hours <> 0 and abs(hours) <= 24),
  kind text not null default 'initiative' check (kind in ('initiative', 'adjustment')),
  note text check (char_length(note) <= 500),
  approved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint hours_ledger_negative_ck check (kind = 'adjustment' or hours > 0)
);
create index hours_ledger_user_idx on public.hours_ledger (user_id, created_at);
create index hours_ledger_school_idx on public.hours_ledger (school_id);
create index hours_ledger_initiative_idx on public.hours_ledger (initiative_id);

-- Hackathons and teams --------------------------------------------------------
create table public.hackathons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete restrict,
  partner_id uuid references public.partners (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 140),
  summary text check (char_length(summary) <= 280),
  description text check (char_length(description) <= 8000),
  status public.hackathon_status not null default 'announced',
  visibility public.visibility not null default 'public',
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  submission_deadline timestamptz,
  min_team_size smallint not null default 2 check (min_team_size between 1 and 10),
  max_team_size smallint not null default 5 check (max_team_size between 1 and 10),
  max_teams int check (max_teams > 0),
  cover_path text check (char_length(cover_path) <= 200),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A')
    || setweight(to_tsvector('simple'::regconfig, private.text_array_to_text(tags)), 'B')
    || setweight(to_tsvector('simple'::regconfig, coalesce(summary, '')), 'C')
    || setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'D')
  ) stored,
  constraint hackathons_team_size_ck check (min_team_size <= max_team_size),
  constraint hackathons_time_ck check (ends_at > starts_at),
  constraint hackathons_registration_ck check (registration_closes_at is null or registration_opens_at is null or registration_closes_at > registration_opens_at)
);
create index hackathons_school_idx on public.hackathons (school_id, status, starts_at);
create index hackathons_search_idx on public.hackathons using gin (search_tsv);
create index hackathons_title_trgm_idx on public.hackathons using gin (title extensions.gin_trgm_ops);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete restrict,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  hackathon_id uuid references public.hackathons (id) on delete set null,   -- set by register_hackathon_team
  name text not null check (char_length(btrim(name)) between 2 and 80),
  description text check (char_length(description) <= 2000),
  is_recruiting boolean not null default true,
  visibility public.visibility not null default 'school',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(name, '')), 'A')
    || setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'C')
  ) stored
);
create index teams_school_idx on public.teams (school_id, is_recruiting);
create index teams_owner_idx on public.teams (owner_id);
create index teams_hackathon_idx on public.teams (hackathon_id);
create index teams_search_idx on public.teams using gin (search_tsv);
create index teams_name_trgm_idx on public.teams using gin (name extensions.gin_trgm_ops);

create table public.team_roles (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 60),   -- "дизайнер", "разработчик", "аналитик"
  description text check (char_length(description) <= 500),
  slots smallint not null default 1 check (slots between 1 and 10),
  filled_count smallint not null default 0,
  is_open boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint team_roles_filled_ck check (filled_count between 0 and slots)
);
create index team_roles_team_idx on public.team_roles (team_id);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  team_role_id uuid references public.team_roles (id) on delete set null,
  role_title text check (char_length(role_title) <= 60),
  is_lead boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index team_members_user_idx on public.team_members (user_id);
create index team_members_role_idx on public.team_members (team_role_id);

create table public.team_applications (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  team_role_id uuid references public.team_roles (id) on delete set null,
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  message text check (char_length(message) <= 1000),
  status public.application_status not null default 'pending',
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index team_applications_pending_uq on public.team_applications (team_id, applicant_id) where status = 'pending';
create index team_applications_applicant_idx on public.team_applications (applicant_id, status);
create index team_applications_team_idx on public.team_applications (team_id, status);
create index team_applications_role_idx on public.team_applications (team_role_id);

-- Works -------------------------------------------------------------------------
create table public.works (
  id uuid primary key default gen_random_uuid(),
  type public.work_type not null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete restrict,
  team_id uuid references public.teams (id) on delete set null,
  hackathon_id uuid references public.hackathons (id) on delete set null,
  reviewer_id uuid references public.profiles (id) on delete set null,      -- teacher chosen at submission (optional)
  title text not null check (char_length(btrim(title)) between 3 and 160),
  summary text check (char_length(summary) <= 500),
  body text check (char_length(body) <= 20000),
  subject text check (char_length(subject) <= 60),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  links jsonb not null default '[]'::jsonb,                                  -- [{url, label, kind: video|repo|other}]
  status public.work_status not null default 'draft',
  visibility public.visibility not null default 'school',
  author_display public.author_display not null,                            -- default filled from profile_private by trigger
  author_label text check (char_length(author_label) <= 80),                -- what non-privileged viewers see (null = anonymous)
  cover_path text check (char_length(cover_path) <= 200),                   -- work-files bucket
  submitted_at timestamptz,
  reviewed_at timestamptz,
  last_grade smallint check (last_grade between 1 and 5),
  defended_at timestamptz,
  revision_count int not null default 0,
  is_hidden boolean not null default false,                                 -- moderation takedown
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A')
    || setweight(to_tsvector('simple'::regconfig, private.text_array_to_text(tags) || ' ' || coalesce(subject, '')), 'B')
    || setweight(to_tsvector('simple'::regconfig, coalesce(summary, '')), 'C')
    || setweight(to_tsvector('simple'::regconfig, coalesce(body, '')), 'D')
  ) stored,
  constraint works_links_ck check (case when jsonb_typeof(links) = 'array'
    then jsonb_array_length(links) <= 10
     and not jsonb_path_exists(links, '$[*] ? (!exists(@.url) || !(@.url like_regex "^https?://"))')
    else false end)
);
create index works_author_idx on public.works (author_id, status);
create index works_team_idx on public.works (team_id);
create index works_school_status_idx on public.works (school_id, status, visibility);
create index works_showcase_idx on public.works (reviewed_at desc) where status = 'reviewed' and visibility = 'public' and not is_hidden;
create index works_search_idx on public.works using gin (search_tsv);
create index works_title_trgm_idx on public.works using gin (title extensions.gin_trgm_ops);
create index works_tags_idx on public.works using gin (tags);
create index works_hackathon_idx on public.works (hackathon_id);
create index works_reviewer_idx on public.works (reviewer_id);

create table public.work_files (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  uploaded_by uuid references public.profiles (id) on delete set null,
  storage_path text not null unique check (char_length(storage_path) <= 300),   -- "<work_id>/<uuid>-<safe-name>"
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),          -- 20 MB (bucket limit too)
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  constraint work_files_path_ck check (split_part(storage_path, '/', 1) = work_id::text)
);
create index work_files_work_idx on public.work_files (work_id, sort_order);
create index work_files_uploader_idx on public.work_files (uploaded_by);

create table public.work_reviews (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  reviewer_id uuid references public.profiles (id) on delete set null,
  decision public.work_status not null check (decision in ('needs_revision', 'reviewed')),
  grade smallint check (grade between 1 and 5),                    -- «Оценка» 1–5
  comment text check (char_length(comment) <= 5000),
  defended_at timestamptz,                                         -- project defence -> project_defense certificate
  created_at timestamptz not null default now(),
  constraint work_reviews_grade_ck check (decision <> 'reviewed' or grade is not null),
  constraint work_reviews_comment_ck check (decision <> 'needs_revision' or coalesce(char_length(btrim(comment)), 0) > 0),
  constraint work_reviews_defense_ck check (defended_at is null or decision = 'reviewed')
);
create index work_reviews_work_idx on public.work_reviews (work_id, created_at desc);
create index work_reviews_reviewer_idx on public.work_reviews (reviewer_id);

create table public.hackathon_teams (
  id uuid primary key default gen_random_uuid(),
  hackathon_id uuid not null references public.hackathons (id) on delete cascade,
  team_id uuid not null unique references public.teams (id) on delete cascade,   -- one hackathon per team
  registered_by uuid references public.profiles (id) on delete set null,
  registered_at timestamptz not null default now(),
  submission_work_id uuid references public.works (id) on delete set null,       -- F3.3 final materials
  submitted_at timestamptz,
  rank smallint check (rank > 0),                                                 -- P2.1 jury
  score numeric(6,2),                                                             -- P2.1 jury
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hackathon_teams_uq unique (hackathon_id, team_id)
);
create index hackathon_teams_hackathon_idx on public.hackathon_teams (hackathon_id);
create index hackathon_teams_work_idx on public.hackathon_teams (submission_work_id);

-- Certificates ------------------------------------------------------------------
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^QDM-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$'),
  kind public.certificate_kind not null,
  status public.certificate_status not null default 'issued',
  recipient_id uuid references public.profiles (id) on delete set null,   -- null after account deletion (row kept, revoked)
  school_id uuid not null references public.schools (id) on delete restrict,
  issued_by uuid references public.profiles (id) on delete set null,
  initiative_id uuid references public.initiatives (id) on delete set null,
  signup_id uuid unique references public.initiative_signups (id) on delete set null,
  work_id uuid references public.works (id) on delete set null,
  review_id uuid references public.work_reviews (id) on delete set null,
  hackathon_id uuid references public.hackathons (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  recipient_name text not null check (char_length(recipient_name) between 1 and 120),  -- snapshot at issue time
  hours numeric(5,1),
  grade smallint check (grade between 1 and 5),
  partner_ids uuid[] not null default '{}',
  snapshot jsonb not null default '{}'::jsonb,              -- {school:{ru,kk,en}, partners:[...], signatory:{name,title}}
  pdf_path text check (char_length(pdf_path) <= 200),       -- cached PDF in the certificates bucket
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id) on delete set null,
  revoke_reason text check (char_length(revoke_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint certificates_revoked_ck check ((status = 'revoked') = (revoked_at is not null)),
  constraint certificates_recipient_ck check (recipient_id is not null or status = 'revoked')
);
create index certificates_recipient_idx on public.certificates (recipient_id, status);
create index certificates_school_idx on public.certificates (school_id, issued_at desc);
create index certificates_initiative_idx on public.certificates (initiative_id);
create index certificates_work_idx on public.certificates (work_id);
create index certificates_review_idx on public.certificates (review_id);
create unique index certificates_defense_uq on public.certificates (work_id, recipient_id) where kind = 'project_defense' and work_id is not null;
create unique index certificates_hackathon_uq on public.certificates (hackathon_id, recipient_id, kind) where hackathon_id is not null;

-- Notifications and Telegram ---------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z_]+\.[a-z_]+$'),   -- e.g. signup.registered, work.reviewed (list in §6)
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  link text check (link ~ '^/' and char_length(link) <= 300),
  read_at timestamptz,
  telegram_status text not null default 'skipped' check (telegram_status in ('skipped', 'pending', 'sent', 'failed')),
  telegram_sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_telegram_pending_idx on public.notifications (created_at) where telegram_status = 'pending';

create table public.telegram_links (
  user_id uuid primary key references public.profiles (id) on delete cascade,   -- one Telegram per account
  telegram_user_id bigint not null unique,                                        -- one account per Telegram
  chat_id bigint not null,
  username text check (char_length(username) <= 64),
  linked_at timestamptz not null default now(),
  last_interaction_at timestamptz,
  is_blocked boolean not null default false
);

create table public.telegram_link_tokens (
  token_hash text primary key,                               -- sha256 of the /start payload; plaintext never stored
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  consumed_by_telegram_user_id bigint
);
create index telegram_link_tokens_user_idx on public.telegram_link_tokens (user_id);

-- Launch module (L1–L6) --------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),      -- /go/[slug]
  school_id uuid not null references public.schools (id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (char_length(description) <= 2000),
  prize_label jsonb not null default '{}'::jsonb check (jsonb_typeof(prize_label) = 'object'),  -- {ru,kk,en}
  status public.campaign_status not null default 'draft',
  registration_starts_at timestamptz,
  registration_ends_at timestamptz,
  redeem_starts_at timestamptz,
  redeem_ends_at timestamptz,
  max_coupons int check (max_coupons > 0),                   -- buffet stock
  issued_count int not null default 0,
  redeemed_count int not null default 0,
  eligible_roles public.app_role[] not null default '{student}',
  require_telegram boolean not null default false,           -- strict L6 mode
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_counts_ck check (issued_count >= 0 and redeemed_count between 0 and issued_count),
  constraint campaigns_stock_ck check (max_coupons is null or issued_count <= max_coupons)
);
create index campaigns_school_idx on public.campaigns (school_id, status);
create index campaigns_created_by_idx on public.campaigns (created_by);

alter table public.profile_private
  add constraint profile_private_campaign_fk foreign key (signup_campaign_id) references public.campaigns (id) on delete set null;

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{22}$'),   -- 128-bit, shown as QR https://<app>/coupon/<token>
  status public.coupon_status not null default 'active',
  issued_at timestamptz not null default now(),
  redeemed_at timestamptz,
  redeemed_by uuid references public.profiles (id) on delete set null,   -- volunteer id (L4)
  voided_at timestamptz,
  voided_by uuid references public.profiles (id) on delete set null,
  void_reason text check (char_length(void_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_one_per_account unique (campaign_id, user_id),       -- L6
  constraint coupons_redeemed_ck check ((status = 'redeemed') = (redeemed_at is not null)),
  constraint coupons_void_ck check ((status = 'void') = (voided_at is not null))
);
create index coupons_campaign_status_idx on public.coupons (campaign_id, status);
create index coupons_user_idx on public.coupons (user_id);
create index coupons_redeemed_by_idx on public.coupons (redeemed_by);
create index coupons_voided_by_idx on public.coupons (voided_by);

create table public.coupon_scans (
  id bigint generated always as identity primary key,
  campaign_id uuid references public.campaigns (id) on delete cascade,
  coupon_id uuid references public.coupons (id) on delete set null,
  scanned_by uuid references public.profiles (id) on delete set null,
  result public.scan_result not null,
  token_prefix text check (char_length(token_prefix) <= 8),   -- first 6 chars only, for support
  scanned_at timestamptz not null default now()
);
create index coupon_scans_campaign_idx on public.coupon_scans (campaign_id, scanned_at desc);
create index coupon_scans_coupon_idx on public.coupon_scans (coupon_id);
create index coupon_scans_scanner_idx on public.coupon_scans (scanned_by, scanned_at desc);

-- Coordinator grants (ROLE5: a status inside a student account) ------------------
create table public.coordinator_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  scope public.coordinator_scope not null,
  school_id uuid references public.schools (id) on delete cascade,
  initiative_id uuid references public.initiatives (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete cascade,
  scope_id uuid generated always as (coalesce(initiative_id, campaign_id, school_id)) stored,  -- canonical name kept
  granted_by uuid references public.profiles (id) on delete set null,
  note text check (char_length(note) <= 200),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint coordinator_grants_scope_ck check (
       (scope = 'school' and school_id is not null and initiative_id is null and campaign_id is null)
    or (scope = 'initiative' and initiative_id is not null and school_id is null and campaign_id is null)
    or (scope = 'campaign' and campaign_id is not null and school_id is null and initiative_id is null))
);
create unique index coordinator_grants_active_uq on public.coordinator_grants (user_id, scope, scope_id) where revoked_at is null;
create index coordinator_grants_user_idx on public.coordinator_grants (user_id) where revoked_at is null;
create index coordinator_grants_school_idx on public.coordinator_grants (school_id);
create index coordinator_grants_initiative_idx on public.coordinator_grants (initiative_id);
create index coordinator_grants_campaign_idx on public.coordinator_grants (campaign_id);

-- Committee shortlists, moderation reports, audit, activity ---------------------
create table public.shortlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,     -- committee member
  student_id uuid not null references public.profiles (id) on delete cascade,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shortlists_uq unique (owner_id, student_id)
);
create index shortlists_student_idx on public.shortlists (student_id);

create table public.reports (                                -- «Пожаловаться»: content/safety reports (N9)
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  target_type text not null check (target_type in ('work', 'initiative', 'team', 'hackathon', 'profile')),
  target_id uuid not null,
  school_id uuid references public.schools (id) on delete set null,   -- routing to the right staff (trigger)
  reason text not null check (reason in ('inappropriate', 'personal_data', 'bullying', 'plagiarism', 'spam', 'other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution_note text check (char_length(resolution_note) <= 1000),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reports_school_status_idx on public.reports (school_id, status);
create index reports_reporter_idx on public.reports (reporter_id);
create index reports_target_idx on public.reports (target_type, target_id);

create table public.audit_log (                              -- append-only; written only by private.audit()
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role public.app_role,
  action text not null check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  target_table text,
  target_id text,
  school_id uuid references public.schools (id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_actor_idx on public.audit_log (actor_id, created_at desc);
create index audit_log_school_idx on public.audit_log (school_id, created_at desc);
create index audit_log_target_idx on public.audit_log (target_table, target_id);
create index audit_log_action_idx on public.audit_log (action, created_at desc);

create table public.activity_days (                          -- G3: daily active use, one row per user per day
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  role public.app_role not null,
  school_id uuid references public.schools (id) on delete set null,
  primary key (user_id, day)
);
create index activity_days_school_day_idx on public.activity_days (school_id, day);

-- Private (never exposed) -------------------------------------------------------
create table private.participant_tokens (                    -- personal QR for attendance (F2.3, F6.3)
  user_id uuid primary key references public.profiles (id) on delete cascade,
  token text not null unique,
  rotated_at timestamptz not null default now()
);

create table private.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  window_start timestamptz not null,
  hits int not null default 1,
  primary key (user_id, action, window_start)
);

create table private.coupon_claim_keys (                     -- L6 dedupe; survives account deletion on purpose
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  key_hash text not null,                                    -- sha256('email:'||canonical) or sha256('tg:'||id)
  coupon_id uuid references public.coupons (id) on delete set null,
  key_kind text not null check (key_kind in ('email', 'telegram')),
  created_at timestamptz not null default now(),
  primary key (campaign_id, key_hash)
);
create index coupon_claim_keys_coupon_idx on private.coupon_claim_keys (coupon_id);

create table private.status_transitions (                    -- §7; read by private.enforce_status_transition()
  machine text not null,
  from_status text not null,
  to_status text not null,
  allowed_actors text not null,                              -- documentation; actors are enforced inside the RPCs
  primary key (machine, from_status, to_status)
);

-- Remaining FK indexes (keeps the performance advisor quiet; ON DELETE SET NULL scans)
create index profile_private_recorded_by_idx on public.profile_private (guardian_consent_recorded_by);
create index profile_private_campaign_idx on public.profile_private (signup_campaign_id);
create index committee_invites_created_by_idx on public.committee_invites (created_by);
create index committee_members_invite_idx on public.committee_members (invite_id);
create index initiatives_approved_by_idx on public.initiatives (approved_by);
create index initiative_signups_marked_by_idx on public.initiative_signups (attendance_marked_by);
create index initiative_signups_confirmed_by_idx on public.initiative_signups (confirmed_by);
create index hours_ledger_approved_by_idx on public.hours_ledger (approved_by);
create index hackathons_partner_idx on public.hackathons (partner_id);
create index hackathons_created_by_idx on public.hackathons (created_by);
create index team_applications_decided_by_idx on public.team_applications (decided_by);
create index hackathon_teams_registered_by_idx on public.hackathon_teams (registered_by);
create index certificates_issued_by_idx on public.certificates (issued_by);
create index certificates_revoked_by_idx on public.certificates (revoked_by);
create index certificates_hackathon_idx on public.certificates (hackathon_id);
create index coordinator_grants_granted_by_idx on public.coordinator_grants (granted_by);
create index coordinator_grants_revoked_by_idx on public.coordinator_grants (revoked_by);
create index reports_resolved_by_idx on public.reports (resolved_by);
