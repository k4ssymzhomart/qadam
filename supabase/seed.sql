-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- LOCAL ONLY. Replace the placeholder password before running `supabase db reset`; never reuse it on a hosted project.
select set_config('qadam.seed_password', 'CHANGE-ME-local-only', false);

create or replace function pg_temp.seed_user(p_id uuid, p_ident text, p_email text, p_first text, p_last text)
returns uuid language plpgsql as $$
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data,
                          raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
          extensions.crypt(current_setting('qadam.seed_password'), extensions.gen_salt('bf')), now(),
          '{"provider": "email", "providers": ["email"]}'::jsonb,
          jsonb_build_object('test_identifier', p_ident, 'first_name', p_first, 'last_name', p_last),
          now(), now(), '', '', '', '')
  on conflict (id) do nothing;
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (p_id::text, p_id, jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true), 'email', now(), now(), now())
  on conflict do nothing;
  return p_id;
end $$;

-- Impersonate a user for RPC calls (auth.uid() reads request.jwt.claims). Pass null to stop.
create or replace function pg_temp.act_as(p_user uuid)
returns void language sql as $$
  select set_config('request.jwt.claims', case when p_user is null then '' else json_build_object('sub', p_user, 'role', 'authenticated')::text end, false)
$$;

-- School and partners ----------------------------------------------------------------------
insert into public.schools (id, slug, name_ru, name_kk, name_en, city) values
  ('00000000-0000-4000-a000-000000000001', 'binom', 'Школа BINOM', 'BINOM мектебі', 'BINOM School', 'Астана');
insert into private.school_secrets (school_id, join_code_hash)
values ('00000000-0000-4000-a000-000000000001', private.sha256_hex('BINOM1'));
insert into public.partners (id, slug, name_ru, name_kk, name_en, kind, logo_path, seal_path, is_active, sort_order) values
  ('00000000-0000-4000-a000-000000000101', 'binom', 'Школа BINOM', 'BINOM мектебі', 'BINOM School', 'school', 'binom/logo.png', 'binom/seal.png', true, 1),
  ('00000000-0000-4000-a000-000000000102', 'bi-group', 'BI Group', 'BI Group', 'BI Group', 'company', 'bi-group/logo.png', 'bi-group/seal.png', true, 2),
  ('00000000-0000-4000-a000-000000000103', 'fc-astana', 'ФК «Астана»', '«Астана» ФК', 'FC Astana', 'sports_club', null, null, false, 3),
  ('00000000-0000-4000-a000-000000000104', 'barys-arena', '«Барыс Арена»', '«Барыс Арена»', 'Barys Arena', 'venue', null, null, false, 4);
insert into public.school_partners (school_id, partner_id, on_certificates, sort_order) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000101', true, 1),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000102', true, 2);

-- Users ----------------------------------------------------------------------------------------
select pg_temp.seed_user('10000000-0000-4000-a000-000000000001', 'admin', 'admin@qadam.test', 'Qadam', 'Admin');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000002', 'zavuch', 'zavuch@binom.test', 'Айдос', 'Маратов');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000003', 'teacher', 'g.serikovna@binom.test', 'Гульнара', 'Серикова');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000004', 'teacher_pending', 'new.teacher@binom.test', 'Нурлан', 'Ахметов');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000005', 'aru', 'aru@binom.test', 'Аружан', 'Сейткали');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000006', 'timur', 'timur@binom.test', 'Тимур', 'Касымов');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000007', 'dana', 'dana@binom.test', 'Дана', 'Омарова');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000008', 'erasyl', 'erasyl@binom.test', 'Ерасыл', 'Нуров');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000009', 'vol2', 'vol2@binom.test', 'Алия', 'Жумабек');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000010', 'vol3', 'vol3@binom.test', 'Мирас', 'Ибраев');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000011', 'vol4', 'vol4@binom.test', 'Камила', 'Бекова');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000012', 'vol5', 'vol5@binom.test', 'Арман', 'Сатпаев');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000013', 'committee', 'admissions@demo-university.test', 'Динара', 'Абенова');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000014', 'stranger', 'stranger@example.test', 'Guest', 'User');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000015', 's1', 's1@binom.test', 'Ербол', 'Жанов');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000016', 's2', 's2@binom.test', 'Сауле', 'Мухтарова');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000017', 's3', 's3@binom.test', 'Данияр', 'Ахмед');
select pg_temp.seed_user('10000000-0000-4000-a000-000000000018', 's4', 's4@binom.test', 'Айгерим', 'Тулеген');

-- Roles (bootstrap by SQL; in the app these go through complete_onboarding / set_teacher_status / set_user_role)
update public.profiles set role = 'admin', display_name = 'Qadam Admin', onboarded_at = now()
where id = '10000000-0000-4000-a000-000000000001';
update public.profiles set role = 'teacher', school_id = '00000000-0000-4000-a000-000000000001', teacher_status = 'pending',
  staff_title = 'Завуч по учебной работе', display_name = 'Айдос Маратович', onboarded_at = now()
where id = '10000000-0000-4000-a000-000000000002';
update public.profiles set role = 'teacher', school_id = '00000000-0000-4000-a000-000000000001', teacher_status = 'pending',
  staff_title = 'Учитель биологии', display_name = 'Гульнара Сериковна', onboarded_at = now()
where id = '10000000-0000-4000-a000-000000000003';
update public.profiles set role = 'teacher', school_id = '00000000-0000-4000-a000-000000000001', teacher_status = 'pending',
  staff_title = 'Учитель информатики', display_name = 'Нурлан Ахметович', onboarded_at = now()
where id = '10000000-0000-4000-a000-000000000004';
update public.profiles set teacher_status = 'verified', teacher_status_changed_at = now()
where id in ('10000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000003');
update public.profiles set role = 'school_admin' where id = '10000000-0000-4000-a000-000000000002';
update public.profile_private set author_display_default = 'name'
where user_id in ('10000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000004');

-- Students: verified with the join code, except erasyl (limited mode) and stranger (not onboarded)
update public.profiles p set school_id = '00000000-0000-4000-a000-000000000001', onboarded_at = now(),
  school_verified_at = case when p.id <> '10000000-0000-4000-a000-000000000008' then now() end,
  school_verified_via = case when p.id <> '10000000-0000-4000-a000-000000000008' then 'join_code' end,
  grade = case p.id when '10000000-0000-4000-a000-000000000005' then 9 when '10000000-0000-4000-a000-000000000006' then 10
                    when '10000000-0000-4000-a000-000000000007' then 11 when '10000000-0000-4000-a000-000000000008' then 7 else 10 end,
  skills = case p.id when '10000000-0000-4000-a000-000000000005' then array['исследование', 'Python', 'экология']
                     when '10000000-0000-4000-a000-000000000006' then array['лидерство', 'дизайн'] else '{}' end,
  interests = case p.id when '10000000-0000-4000-a000-000000000005' then array['экология', 'химия'] else '{}' end
where p.id in ('10000000-0000-4000-a000-000000000005', '10000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000007',
               '10000000-0000-4000-a000-000000000008', '10000000-0000-4000-a000-000000000009', '10000000-0000-4000-a000-000000000010',
               '10000000-0000-4000-a000-000000000011', '10000000-0000-4000-a000-000000000012', '10000000-0000-4000-a000-000000000015',
               '10000000-0000-4000-a000-000000000016', '10000000-0000-4000-a000-000000000017', '10000000-0000-4000-a000-000000000018');
update public.profile_private set birth_year = 2011, pseudonym = 'Star-9', guardian_name = 'Сейткали Г.', guardian_contact = '+77010000000',
  guardian_consent_at = now(), guardian_consent_method = 'school_form', guardian_consent_recorded_by = '10000000-0000-4000-a000-000000000002'
where user_id = '10000000-0000-4000-a000-000000000005';
update public.profile_private set birth_year = 2009, pseudonym = 'GreenHouse' where user_id = '10000000-0000-4000-a000-000000000007';
update public.profiles set committee_visible = true where id = '10000000-0000-4000-a000-000000000005';

-- Committee (in the app: create_committee_invite + complete_onboarding)
insert into public.committee_invites (id, code_hash, code_hint, institution_name, created_by, max_uses, used_count, expires_at)
values ('00000000-0000-4000-a000-000000000301', private.sha256_hex('KOM-DEMO-0001'), '0001', 'Demo University',
        '10000000-0000-4000-a000-000000000001', 5, 1, now() + interval '90 days');
insert into public.committee_members (user_id, invite_id, institution_name)
values ('10000000-0000-4000-a000-000000000013', '00000000-0000-4000-a000-000000000301', 'Demo University');
update public.profiles set role = 'committee', display_name = 'Динара Абенова', onboarded_at = now()
where id = '10000000-0000-4000-a000-000000000013';

-- Initiatives ------------------------------------------------------------------------------------
insert into public.initiatives (id, school_id, created_by, title, summary, format, status, visibility, starts_at, ends_at, location,
                                capacity, hours_awarded, tags, partner_ids, approved_by, approved_at) values
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
   'Субботник в Ботаническом саду', 'Уборка аллей и посадка саженцев', 'offline', 'published', 'school',
   now() + interval '3 days', now() + interval '3 days 3 hours', 'Ботанический сад, главный вход', 3, 3, array['экология'],
   '{}', '10000000-0000-4000-a000-000000000003', now()),
  ('20000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
   'Онлайн-марафон чтения для младших классов', 'Читаем сказки по видеосвязи', 'online', 'published', 'public',
   now() + interval '7 days', now() + interval '7 days 2 hours', null, null, 2, array['чтение'],
   array['00000000-0000-4000-a000-000000000102']::uuid[], '10000000-0000-4000-a000-000000000003', now()),
  ('20000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000002',
   'Сбор макулатуры', 'Школьная акция', 'offline', 'published', 'public',
   now() - interval '3 days', now() - interval '3 days' + interval '2 hours', 'Школьный двор', 20, 2, array['экология'],
   '{}', '10000000-0000-4000-a000-000000000002', now() - interval '10 days'),
  ('20000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
   'Черновик: экскурсия в музей', null, 'offline', 'draft', 'school',
   now() + interval '20 days', now() + interval '20 days 3 hours', 'Национальный музей', 25, 3, '{}', '{}', null, null);
insert into public.initiatives (id, school_id, created_by, proposed_by_student, title, summary, format, status, visibility, starts_at, ends_at,
                                location, capacity, hours_awarded, tags) values
  ('20000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000007', true,
   'Квиз по экологии для 7-х классов', 'Предложение ученика', 'offline', 'pending_approval', 'school',
   now() + interval '14 days', now() + interval '14 days 1 hour', 'Актовый зал', 40, 0, array['экология', 'квиз']);

-- Real flows, impersonating the actors
select pg_temp.act_as('10000000-0000-4000-a000-000000000005'); select public.join_initiative('20000000-0000-4000-a000-000000000001');
select pg_temp.act_as('10000000-0000-4000-a000-000000000007'); select public.join_initiative('20000000-0000-4000-a000-000000000001');
select pg_temp.act_as('10000000-0000-4000-a000-000000000015'); select public.join_initiative('20000000-0000-4000-a000-000000000001');
select pg_temp.act_as('10000000-0000-4000-a000-000000000016'); select public.join_initiative('20000000-0000-4000-a000-000000000001');  -- waitlisted
select pg_temp.act_as('10000000-0000-4000-a000-000000000005'); select public.join_initiative('20000000-0000-4000-a000-000000000002');
-- I3 happened last week: signups registered before it started, then attendance + confirmation
insert into public.initiative_signups (initiative_id, user_id, status, registered_at) values
  ('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000005', 'registered', now() - interval '6 days'),
  ('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000007', 'registered', now() - interval '6 days'),
  ('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000017', 'registered', now() - interval '6 days');
select pg_temp.act_as('10000000-0000-4000-a000-000000000002');   -- Δ3: zavuch created and approved I3, so only a curator marks and confirms
select public.mark_attendance('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000005');
select public.mark_attendance('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000007');
select public.mark_attendance('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000017', p_present => false);
select public.confirm_attendance('20000000-0000-4000-a000-000000000003',
  array[(select id from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-000000000003'
         and user_id = '10000000-0000-4000-a000-000000000005')]);   -- dana stays "attended, not confirmed"

-- P3 (Δ3) demo data: categories, interests as category keys, an initiative happening now (I6) and one that ended
-- yesterday with marks but no confirmation (I7), and fixed participant tokens so e2e tests can inject scans.
update public.initiatives set category = 'ecology'
where id in ('20000000-0000-4000-a000-000000000001', '20000000-0000-4000-a000-000000000003', '20000000-0000-4000-a000-000000000004');
update public.initiatives set category = 'education'
where id in ('20000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000005');
update public.profiles set interests = array['ecology', 'science'] where id = '10000000-0000-4000-a000-000000000005';
insert into public.initiatives (id, school_id, created_by, title, summary, description, format, status, visibility, starts_at, ends_at,
                                location, capacity, hours_awarded, category, tags, approved_by, approved_at) values
  ('20000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
   'Помощь в школьной библиотеке', 'Расставляем новые книги по полкам', 'Разбираем коробки с книгами и подписываем полки. Возьми хорошее настроение.',
   'offline', 'published', 'school', now() - interval '30 minutes', now() + interval '2 hours', 'Школьная библиотека, 2 этаж',
   10, 2, 'education', array['книги'], '10000000-0000-4000-a000-000000000003', now() - interval '2 days'),
  ('20000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
   'Уборка школьного двора', 'Осенний субботник у школы', 'Собираем листья и мусор. Перчатки и мешки дадим.',
   'offline', 'published', 'school', now() - interval '1 day 3 hours', now() - interval '1 day', 'Школьный двор',
   15, 3, 'ecology', array['экология'], '10000000-0000-4000-a000-000000000003', now() - interval '5 days');
insert into public.initiative_signups (initiative_id, user_id, status, registered_at) values
  ('20000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000005', 'registered', now() - interval '1 day'),
  ('20000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000015', 'registered', now() - interval '1 day'),
  ('20000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000016', 'registered', now() - interval '1 day'),
  ('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000005', 'registered', now() - interval '3 days'),
  ('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000015', 'registered', now() - interval '3 days'),
  ('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000018', 'registered', now() - interval '3 days');
insert into private.participant_tokens (user_id, token) values
  ('10000000-0000-4000-a000-000000000005', 'seedAruParticipant0001'),
  ('10000000-0000-4000-a000-000000000015', 'seedS1xParticipant0001'),
  ('10000000-0000-4000-a000-000000000016', 'seedS2xParticipant0001'),
  ('10000000-0000-4000-a000-000000000018', 'seedS4xParticipant0001'),
  ('10000000-0000-4000-a000-000000000006', 'seedTimParticipant0001');
select pg_temp.act_as('10000000-0000-4000-a000-000000000003');   -- the curator marks I7; s4 stays registered (no-show at confirmation)
select public.mark_attendance('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000005');
select public.mark_attendance('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000015');

-- Teams and hackathon -------------------------------------------------------------------------------
insert into public.hackathons (id, school_id, partner_id, created_by, title, summary, status, visibility, registration_opens_at,
                               registration_closes_at, starts_at, ends_at, submission_deadline, min_team_size, max_team_size, max_teams, tags) values
  ('40000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000102',
   '10000000-0000-4000-a000-000000000002', 'BINOM × BI Group Smart City Hack', 'Решения для умного города', 'registration_open', 'public',
   now() - interval '1 day', now() + interval '10 days', now() + interval '12 days', now() + interval '13 days',
   now() + interval '13 days', 2, 4, 20, array['умный город']);
insert into public.teams (id, school_id, owner_id, name, description) values
  ('30000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000006',
   'Smart Astana', 'Делаем карту доступной среды'),
  ('30000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000007',
   'Eco Coders', 'Датчики качества воздуха');
insert into public.team_roles (id, team_id, title, slots, filled_count, is_open, sort_order) values
  ('31000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001', 'дизайнер', 1, 0, true, 1),
  ('31000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000001', 'разработчик', 1, 1, false, 2),
  ('31000000-0000-4000-a000-000000000003', '30000000-0000-4000-a000-000000000001', 'аналитик', 1, 0, true, 3),
  ('31000000-0000-4000-a000-000000000004', '30000000-0000-4000-a000-000000000002', 'разработчик', 2, 0, true, 1);
insert into public.team_members (team_id, user_id, team_role_id, role_title) values
  ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000005', '31000000-0000-4000-a000-000000000002', 'разработчик'),
  ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000015', null, 'исследователь');
select pg_temp.act_as('10000000-0000-4000-a000-000000000006');
select public.register_hackathon_team('40000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001');
select pg_temp.act_as('10000000-0000-4000-a000-000000000018');
select public.apply_to_team('30000000-0000-4000-a000-000000000002', '31000000-0000-4000-a000-000000000004', 'Умею паять и писать на C++');

-- Works in every status ---------------------------------------------------------------------------
insert into public.works (id, type, author_id, school_id, team_id, title, summary, body, subject, tags, links, status, visibility,
                          author_display, submitted_at, reviewed_at, last_grade) values
  ('50000000-0000-4000-a000-000000000001', 'research', '10000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001', null,
   'Качество воды в реке Есиль', 'Пробы воды в пяти точках города осенью 2026 года и сравнение с нормами.',
   repeat('Методика и результаты. ', 20), 'chemistry', array['экология', 'вода'], '[]'::jsonb, 'reviewed', 'public', 'pseudonym',
   now() - interval '9 days', now() - interval '7 days', 5),
  ('50000000-0000-4000-a000-000000000002', 'project', '10000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001', null,
   'Умная теплица', 'Автополив и датчики влажности на Arduino для школьной теплицы.', repeat('Описание проекта. ', 20),
   'informatics', array['arduino'], '[{"url": "https://github.com/example/greenhouse", "label": "GitHub", "kind": "repo"}]'::jsonb,
   'reviewed', 'school', 'name', now() - interval '5 days', now() - interval '4 days', 4),
  ('50000000-0000-4000-a000-000000000003', 'research', '10000000-0000-4000-a000-000000000015', '00000000-0000-4000-a000-000000000001', null,
   'Шум на переменах', 'Замеры уровня шума в коридорах школы и предложения по снижению.', repeat('Замеры. ', 30),
   'physics', array['звук'], '[{"url": "https://example.org/data", "label": "Данные", "kind": "other"}]'::jsonb,
   'submitted', 'school', 'pseudonym', now() - interval '1 day', null, null),
  ('50000000-0000-4000-a000-000000000004', 'project', '10000000-0000-4000-a000-000000000016', '00000000-0000-4000-a000-000000000001', null,
   'Школьная газета онлайн', 'Сайт школьной газеты.', repeat('Текст. ', 30), 'russian', '{}',
   '[{"url": "https://example.org/gazeta", "label": "Сайт", "kind": "other"}]'::jsonb,
   'needs_revision', 'school', 'name', now() - interval '6 days', now() - interval '2 days', null),
  ('50000000-0000-4000-a000-000000000005', 'research', '10000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001', null,
   'Черновик: микропластик', null, null, 'biology', '{}', '[]'::jsonb, 'draft', 'school', 'pseudonym', null, null, null),
  ('50000000-0000-4000-a000-000000000006', 'project', '10000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-000000000001', 'Карта доступной среды Астаны', 'Карта пандусов и лифтов для людей с инвалидностью.',
   repeat('Описание. ', 30), 'informatics', array['доступность', 'карта'],
   '[{"url": "https://example.org/map", "label": "Карта", "kind": "other"}]'::jsonb, 'submitted', 'public', 'anonymous',
   now() - interval '2 days', null, null);
update public.works set reviewer_id = '10000000-0000-4000-a000-000000000003' where id = '50000000-0000-4000-a000-000000000003';
insert into public.work_files (work_id, uploaded_by, storage_path, file_name, mime_type, size_bytes) values
  ('50000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000005',
   '50000000-0000-4000-a000-000000000001/0b1d-report.pdf', 'Отчёт.pdf', 'application/pdf', 1843200);
insert into public.work_reviews (work_id, reviewer_id, decision, grade, comment, created_at) values
  ('50000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003', 'reviewed', 5, 'Отличная методика.', now() - interval '7 days'),
  ('50000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000003', 'reviewed', 4, 'Добавьте схему.', now() - interval '4 days'),
  ('50000000-0000-4000-a000-000000000004', '10000000-0000-4000-a000-000000000003', 'needs_revision', null,
   'Нет раздела о целях проекта.', now() - interval '2 days');
select pg_temp.act_as('10000000-0000-4000-a000-000000000003');
select public.review_work('50000000-0000-4000-a000-000000000006', 'reviewed', 5::smallint, 'Сильная защита', true);   -- 3 defence certificates

-- Launch campaign (L1–L6) ----------------------------------------------------------------------------
insert into public.campaigns (id, slug, school_id, title, description, prize_label, redeem_location, status, registration_starts_at, registration_ends_at,
                              redeem_starts_at, redeem_ends_at, max_coupons, created_by) values
  ('60000000-0000-4000-a000-000000000001', 'launch', '00000000-0000-4000-a000-000000000001', 'Запуск Qadam в BINOM',
   'Зарегистрируйся и получи купон в буфет', '{"ru": "1 бесплатная позиция в буфете", "kk": "Буфеттен 1 тегін тағам", "en": "1 free item at the buffet"}',
   '{"ru": "Буфет, 1 этаж", "kk": "Буфет, 1-қабат", "en": "Buffet, 1st floor"}',
   'live', now() - interval '1 hour', now() + interval '1 day', now() - interval '1 hour', now() + interval '1 day', 300,
   '10000000-0000-4000-a000-000000000002');
select pg_temp.act_as('10000000-0000-4000-a000-000000000002');
select public.grant_coordinator(u.id, 'campaign', '60000000-0000-4000-a000-000000000001', now() + interval '2 days', 'Буфет, запуск')
from (values ('10000000-0000-4000-a000-000000000006'::uuid), ('10000000-0000-4000-a000-000000000009'::uuid),
             ('10000000-0000-4000-a000-000000000010'::uuid), ('10000000-0000-4000-a000-000000000011'::uuid),
             ('10000000-0000-4000-a000-000000000012'::uuid)) u(id);
select public.grant_coordinator('10000000-0000-4000-a000-000000000006', 'school', '00000000-0000-4000-a000-000000000001', null, 'Совет учеников');
select pg_temp.act_as('10000000-0000-4000-a000-000000000005'); select public.issue_launch_coupon('launch');
select pg_temp.act_as('10000000-0000-4000-a000-000000000007'); select public.issue_launch_coupon('launch');
select pg_temp.act_as('10000000-0000-4000-a000-000000000015'); select public.issue_launch_coupon('launch');
select pg_temp.act_as('10000000-0000-4000-a000-000000000006');
select public.redeem_coupon((select token from public.coupons where user_id = '10000000-0000-4000-a000-000000000007'));
select public.redeem_coupon((select token from public.coupons where user_id = '10000000-0000-4000-a000-000000000007'));   -- already_used
select pg_temp.act_as('10000000-0000-4000-a000-000000000001');
select public.void_coupon((select id from public.coupons where user_id = '10000000-0000-4000-a000-000000000015'), 'Дубликат аккаунта');

select pg_temp.act_as(null);
