-- Δ4 · P4 · gap fills G9–G20 (PROGRESS.md › P4 › Decisions): what two independent reviews found. G8 is in 031, the files of G14 in 060.
begin;
select plan(89);

-- Setup as postgres (ids from supabase/seed.sql). Smart Astana …0001: timur (owner), aru, s1; registered for hackathon …01.
-- Eco Coders …0002: dana (owner); here also s2, a second lead s3 and vol2.
create function pg_temp.person(p_key text) returns uuid language sql as $$ select tests.get_supabase_uid(p_key) $$;
create function pg_temp.told(p_kind text) returns text[] language sql as $$       -- who has been told, by display name
  select coalesce(array_agg(distinct p.display_name order by p.display_name), '{}')
  from public.notifications n join public.profiles p on p.id = n.user_id where n.kind = p_kind and n.created_at = now() $$;
grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

insert into public.team_members (team_id, user_id, is_lead, joined_at) values
  ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000017', true, now() + interval '1 minute'),    -- s3, a second lead
  ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000016', false, now() + interval '2 minutes');  -- s2
insert into public.hackathons (id, school_id, title, status, starts_at, ends_at, min_team_size, max_team_size) values
  ('40000000-0000-4000-a000-0000000000b1', '00000000-0000-4000-a000-000000000001', 'Второй хакатон', 'registration_open',
   now() + interval '10 days', now() + interval '11 days', 3, 4);
insert into public.works (id, type, author_id, school_id, team_id, hackathon_id, title, body, links, status, visibility, author_display, created_at) values
  ('50000000-0000-4000-a000-0000000000b1', 'project', '10000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-000000000001', null, 'Работа Аружан с командой', repeat('т', 120), '[{"url":"https://github.com/a/b"}]', 'draft', 'school', 'pseudonym', now()),
  ('50000000-0000-4000-a000-0000000000b2', 'project', '10000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-000000000001', 'Материалы хакатона', repeat('т', 120), '[{"url":"https://github.com/a/b"}]', 'draft', 'school', 'pseudonym', now()),
  ('50000000-0000-4000-a000-0000000000b3', 'project', '10000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-000000000001', 'Второй экземпляр материалов', repeat('т', 120), '[{"url":"https://github.com/a/b"}]', 'draft', 'school', 'pseudonym', now() + interval '1 second'),
  ('50000000-0000-4000-a000-0000000000b4', 'project', '10000000-0000-4000-a000-000000000016', '00000000-0000-4000-a000-000000000001',
   null, null, 'Личная работа s2', repeat('т', 120), '[{"url":"https://github.com/a/b"}]', 'draft', 'school', 'name', now());

-- G9 · an author keeps the own work after leaving the team -----------------------------------------------------
select tests.authenticate_as('aru');
select throws_ok($$ update public.works set team_id = '30000000-0000-4000-a000-000000000002' where id = '50000000-0000-4000-a000-0000000000b1' $$,
                 '42501', 'forbidden', 'a work never moves into a team its author is not in');
delete from public.team_members where team_id = '30000000-0000-4000-a000-000000000001' and user_id = auth.uid();
select results_eq($$ update public.works set title = 'Работа Аружан, дальше одна' where id = '50000000-0000-4000-a000-0000000000b1' returning title $$,
                  array['Работа Аружан, дальше одна'], 'having left the team, the author goes on with the own work');
select results_eq($$ select private.can_edit_work('50000000-0000-4000-a000-0000000000b1') $$, array[true], 'and with its files');
select is_empty($$ update public.works set title = 'x' where id = '50000000-0000-4000-a000-0000000000b2' returning id $$,
                'the materials of a registered team are the team''s, whoever opened the sheet first');
select results_eq($$ select private.can_edit_work('50000000-0000-4000-a000-0000000000b2'), private.can_view_work('50000000-0000-4000-a000-0000000000b2') $$,
                  $$ values (false, true) $$, 'their files are closed for writing as well; reading stays');
select tests.authenticate_as('s1');
select results_eq($$ update public.works set title = 'Материалы, правка s1' where id = '50000000-0000-4000-a000-0000000000b2' returning title $$,
                  array['Материалы, правка s1'], 'a member of the team edits them');
select results_eq($$ update public.works set title = 'Правка s1' where id = '50000000-0000-4000-a000-0000000000b1' returning title $$,
                  array['Правка s1'], 'and the other works of the team, as before');
select throws_ok($$ update public.works set team_id = null where id = '50000000-0000-4000-a000-0000000000b1' $$, '42501', 'forbidden',
                 'only the author takes a work out of the team');
select tests.authenticate_as('aru');
select results_eq($$ update public.works set team_id = null where id = '50000000-0000-4000-a000-0000000000b1' returning team_id is null $$,
                  array[true], 'the author does');
select tests.authenticate_as_service_role();
insert into public.team_members (team_id, user_id) values ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000005');

-- G10 · who gets a work that is sent ----------------------------------------------------------------------------
update public.works set reviewer_id = '10000000-0000-4000-a000-000000000003' where id = '50000000-0000-4000-a000-000000000004';
select tests.authenticate_as('s2');
select results_eq($$ select public.submit_work('50000000-0000-4000-a000-000000000004')::text $$, array['submitted'], 'sent again without choosing a teacher');
select results_eq($$ select reviewer_id is null from public.works where id = '50000000-0000-4000-a000-000000000004' $$, array[true],
                  'the work goes to the school pool, not to the teacher of the first time');
select tests.authenticate_as_service_role();
select is(pg_temp.told('work.submitted'), array['Айдос Маратович'], 'the pool is told, the earlier teacher is not');
update public.works set status = 'needs_revision' where id = '50000000-0000-4000-a000-000000000004';
delete from public.notifications where kind = 'work.submitted' and created_at = now();
select tests.authenticate_as('s2');
select public.submit_work('50000000-0000-4000-a000-000000000004', '10000000-0000-4000-a000-000000000003');
select results_eq($$ select reviewer_id from public.works where id = '50000000-0000-4000-a000-000000000004' $$,
                  array['10000000-0000-4000-a000-000000000003'::uuid], 'a chosen teacher gets it');
select tests.authenticate_as_service_role();
select is(pg_temp.told('work.submitted'), array['Гульнара Сериковна'], 'and is the only one told');

-- G11 · a removed account does not count, hears nothing and leads nothing ------------------------------------------
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000017', false) $$, 'the school removes s3');
select tests.authenticate_as_service_role();
delete from public.team_applications where applicant_id = '10000000-0000-4000-a000-000000000018';
delete from public.notifications where kind in ('team.application_new', 'hackathon.registered') and created_at = now();
select tests.authenticate_as('s4');
select lives_ok($$ select public.apply_to_team('30000000-0000-4000-a000-000000000002', null, 'Хочу помочь с дизайном') $$, 's4 applies to Eco Coders');
select tests.authenticate_as_service_role();
select is(pg_temp.told('team.application_new'), array['Дана О.'], 'the removed second lead is not told who applies');
select tests.authenticate_as('dana');
select throws_ok($$ select public.register_hackathon_team('40000000-0000-4000-a000-0000000000b1', '30000000-0000-4000-a000-000000000002') $$,
                 'P0001', 'team_size_out_of_range', 'two confirmed members and a removed one are not three');
select tests.authenticate_as_service_role();
insert into public.team_members (team_id, user_id) values ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000009');
select tests.authenticate_as('dana');
select lives_ok($$ select public.register_hackathon_team('40000000-0000-4000-a000-0000000000b1', '30000000-0000-4000-a000-000000000002') $$,
                'with a third confirmed member the team registers');
select tests.authenticate_as_service_role();
select is(pg_temp.told('hackathon.registered'), array['Алия Ж.', 'Дана О.', 'Сауле М.'], 'the news goes to the confirmed members only');

-- G12 · a team does not stay with a lead whom the school has removed --------------------------------------------------
select tests.authenticate_as('dana');
select throws_ok($$ select public.transfer_team_ownership('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000017') $$,
                 'P0001', 'new_owner_must_be_member', 'nobody hands a team to a removed account');
select throws_ok($$ select public.transfer_team_ownership('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000018') $$,
                 'P0001', 'new_owner_must_be_member', 'nor to somebody outside the team');
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000007', false) $$, 'the school removes dana, the lead');
select tests.authenticate_as_service_role();
select results_eq($$ select owner_id from public.teams where id = '30000000-0000-4000-a000-000000000002' $$,
                  array['10000000-0000-4000-a000-000000000009'::uuid], 'the team passes to the confirmed member who joined first');
select results_eq($$ select user_id from public.team_members where team_id = '30000000-0000-4000-a000-000000000002' and is_lead order by 1 $$,
                  array['10000000-0000-4000-a000-000000000009', '10000000-0000-4000-a000-000000000017']::uuid[],
                  'who leads it now, next to the second lead of before');
select results_eq($$ select is_recruiting from public.teams where id = '30000000-0000-4000-a000-000000000002' $$, array[true], 'and goes on looking for people');
select tests.authenticate_as('dana');
select is_empty($$ delete from public.teams where id = '30000000-0000-4000-a000-000000000002' returning id $$, 'dana cannot delete it any more');
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000007', true) $$, 'the school confirms dana again');
select tests.authenticate_as('dana');
select results_eq($$ select '30000000-0000-4000-a000-000000000002' in (select private.my_team_ids()),
                            '30000000-0000-4000-a000-000000000002' in (select private.my_led_team_ids()) $$,
                  $$ values (true, false) $$, 'who comes back as a member');
select throws_ok($$ select public.transfer_team_ownership('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000007') $$,
                 '42501', 'forbidden', 'and does not take the team back alone');
select tests.authenticate_as('vol2');
select lives_ok($$ select public.transfer_team_ownership('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000007') $$,
                'the new lead can hand it back');

insert into public.teams (name) values ('Одиночка');                                                -- vol2 alone, with a removed member
select tests.authenticate_as_service_role();
insert into public.team_members (team_id, user_id, is_lead)
select id, '10000000-0000-4000-a000-000000000017', true from public.teams where name = 'Одиночка';
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000009', false) $$, 'the school removes a lead without confirmed members');
select tests.authenticate_as_service_role();
select results_eq($$ select owner_id, is_recruiting from public.teams where name = 'Одиночка' $$,
                  $$ values ('10000000-0000-4000-a000-000000000009'::uuid, false) $$, 'the team waits, and does not look for people');
select tests.authenticate_as('vol2');
select is_empty($$ delete from public.teams where name = 'Одиночка' returning id $$, 'a removed lead does not delete the team');
select throws_ok($$ select public.transfer_team_ownership((select id from public.teams where name = 'Одиночка'), '10000000-0000-4000-a000-000000000017') $$,
                 '42501', 'forbidden', 'nor gives it away');

-- G10 · only a confirmed student asks the teachers of the school
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000016', false) $$, 'the school removes s2');
select tests.authenticate_as('s2');
select results_eq($$ update public.works set title = 'Личная работа, правка' where id = '50000000-0000-4000-a000-0000000000b4' returning title $$,
                  array['Личная работа, правка'], 'own works stay');
select throws_ok($$ select public.submit_work('50000000-0000-4000-a000-0000000000b4') $$, '42501', 'not_a_verified_student', 'but do not go to its teachers');

-- G13 · final materials: sent, once, and by nobody taken away ------------------------------------------------------------
select tests.authenticate_as_service_role();
update public.hackathons set status = 'in_progress' where id = '40000000-0000-4000-a000-000000000001';
select tests.authenticate_as('aru');
select is_empty($$ delete from public.works where id = '50000000-0000-4000-a000-0000000000b2' returning id $$,
                'the draft the whole team fills is not deleted by the member who opened the sheet first');
select throws_ok($$ update public.works set team_id = null where id = '50000000-0000-4000-a000-0000000000b2' $$, '42501', 'forbidden',
                 'nor taken out of the team');
select throws_ok($$ update public.works set hackathon_id = null where id = '50000000-0000-4000-a000-0000000000b2' $$, '42501', 'forbidden',
                 'nor out of the hackathon');
select results_eq($$ delete from public.works where id = '50000000-0000-4000-a000-0000000000b3' returning id $$,
                  array['50000000-0000-4000-a000-0000000000b3'::uuid], 'a second copy goes, as when two members open the sheet at once');
select tests.authenticate_as('timur');
select throws_ok($$ select public.submit_hackathon_materials('40000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001',
                      '50000000-0000-4000-a000-0000000000b2') $$, 'P0001', 'invalid_transition', 'a draft is not handed in: it could still be written');
select is_empty($$ select * from public.hackathon_submissions('40000000-0000-4000-a000-000000000001') $$, 'the team has handed in nothing');
select public.submit_work('50000000-0000-4000-a000-0000000000b2');
select lives_ok($$ select public.submit_hackathon_materials('40000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001',
                     '50000000-0000-4000-a000-0000000000b2') $$, 'the sent work is');
select tests.authenticate_as_service_role();
update public.hackathon_teams set submitted_at = now() - interval '1 hour' where team_id = '30000000-0000-4000-a000-000000000001';
select tests.authenticate_as('timur');
select lives_ok($$ select public.submit_hackathon_materials('40000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001',
                     '50000000-0000-4000-a000-0000000000b2') $$, 'a repeated tap is quiet');
select results_eq($$ select submitted_at < now() - interval '30 minutes' from public.hackathon_submissions('40000000-0000-4000-a000-000000000001') $$,
                  array[true], 'and keeps the time of the first');
select throws_ok($$ select public.submit_hackathon_materials('40000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001',
                      '50000000-0000-4000-a000-000000000006') $$, 'P0001', 'submission_closed', 'another work does not replace what is handed in');
select tests.authenticate_as_service_role();
update public.hackathons set status = 'judging' where id = '40000000-0000-4000-a000-000000000001';
select tests.authenticate_as('aru');
select is_empty($$ delete from public.works where id = '50000000-0000-4000-a000-0000000000b2' returning id $$, 'the jury does not lose it either');
select tests.authenticate_as('admin');
select results_eq($$ delete from public.works where id = '50000000-0000-4000-a000-0000000000b2' returning id $$,
                  array['50000000-0000-4000-a000-0000000000b2'::uuid], 'the admin can still delete a work');

-- G14 · no signed upload links: Storage asks the policy when the link is made, not when it is used ----------------------------
select tests.authenticate_as_service_role();
insert into public.works (id, type, author_id, school_id, title, status, visibility, author_display)
values ('50000000-0000-4000-a000-0000000000b5', 'project', '10000000-0000-4000-a000-000000000018', '00000000-0000-4000-a000-000000000001',
        'Черновик s4', 'draft', 'school', 'name');
select tests.authenticate_as('s4');
select set_config('storage.operation', 'storage.object.sign_upload_url', true);
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('work-files', '50000000-0000-4000-a000-0000000000b5/link.pdf') $$,
                 '42501', null, 'no link to upload later');
select set_config('storage.operation', 'object.sign_upload_url', true);
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('work-files', '50000000-0000-4000-a000-0000000000b5/link.pdf') $$,
                 '42501', null, 'under either name of the operation');
select set_config('storage.operation', 'storage.object.upload', true);
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('work-files', '50000000-0000-4000-a000-0000000000b5/file.pdf') $$,
                'an ordinary upload is fine');
select set_config('storage.operation', 'storage.object.sign_upload_url', true);
select is_empty($$ update storage.objects set metadata = '{}' where name = '50000000-0000-4000-a000-0000000000b5/file.pdf' returning id $$,
                'nor a link that replaces a file');
select set_config('storage.operation', 'storage.object.upload_update', true);
select isnt_empty($$ update storage.objects set metadata = '{}' where name = '50000000-0000-4000-a000-0000000000b5/file.pdf' returning id $$,
                  'replacing it at once is allowed while the work is a draft');
select set_config('storage.operation', '', true);

-- G15 · files and signatures ----------------------------------------------------------------------------------------------
select lives_ok($$ insert into public.work_files (work_id, storage_path, file_name, mime_type, size_bytes)
                   values ('50000000-0000-4000-a000-0000000000b5', '50000000-0000-4000-a000-0000000000b5/file.pdf', 'Файл.pdf', 'application/pdf', 10) $$,
                'the author attaches a file to a draft');
select isnt_empty($$ delete from public.work_files where work_id = '50000000-0000-4000-a000-0000000000b5' returning id $$, 'and removes it');
select tests.authenticate_as_service_role();
select lives_ok($$ insert into public.work_files (work_id, uploaded_by, storage_path, file_name, mime_type, size_bytes)
                   values ('50000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000007', '50000000-0000-4000-a000-000000000002/x.pdf',
                           'x.pdf', 'application/pdf', 10) $$, 'the server is not asked for the status');
select tests.authenticate_as('dana');
select is_empty($$ delete from public.work_files where work_id = '50000000-0000-4000-a000-000000000002' returning id $$, 'the files of a reviewed work stay');
select tests.authenticate_as('admin');
select isnt_empty($$ delete from public.work_files where work_id = '50000000-0000-4000-a000-000000000002' returning id $$, 'except for the admin');
select tests.authenticate_as_service_role();
-- A signature that was being written while the grade changed kept the old answer; sending the work asks again.
update public.profiles set grade = 7 where id = '10000000-0000-4000-a000-000000000018';
update public.works set public_author_label = 'Айгерим Т.' where id = '50000000-0000-4000-a000-0000000000b5';
update public.works set status = 'submitted' where id = '50000000-0000-4000-a000-0000000000b5';
select results_eq($$ select author_label, public_author_label from public.works where id = '50000000-0000-4000-a000-0000000000b5' $$,
                  $$ values ('Айгерим Т.', null::text) $$, 'the public label is asked for again whenever a work moves on');

-- G16 · an account goes ------------------------------------------------------------------------------------------------------
insert into public.teams (id, school_id, owner_id, name)
values ('30000000-0000-4000-a000-0000000000b9', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000010', 'Уходящие');   -- vol3
insert into public.team_members (team_id, user_id, is_lead, joined_at) values
  ('30000000-0000-4000-a000-0000000000b9', '10000000-0000-4000-a000-000000000017', true, now() + interval '1 minute'),      -- s3, removed, a second lead
  ('30000000-0000-4000-a000-0000000000b9', '10000000-0000-4000-a000-000000000011', false, now() + interval '2 minutes');    -- vol4
insert into public.works (id, type, author_id, school_id, team_id, title, status, visibility, author_display, reviewed_at) values
  ('50000000-0000-4000-a000-0000000000b6', 'project', '10000000-0000-4000-a000-000000000010', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-0000000000b9', 'Черновик с именем', 'draft', 'school', 'name', null),
  ('50000000-0000-4000-a000-0000000000b7', 'project', '10000000-0000-4000-a000-000000000010', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-0000000000b9', 'Проверенная работа с именем', 'reviewed', 'school', 'name', now()),
  ('50000000-0000-4000-a000-0000000000b8', 'project', '10000000-0000-4000-a000-000000000010', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-0000000000b9', 'Проверенная работа с псевдонимом', 'reviewed', 'school', 'pseudonym', now());
select tests.authenticate_as_service_role();
select lives_ok($$ select public.prepare_account_deletion('10000000-0000-4000-a000-000000000010') $$, 'vol3 deletes the account');
select tests.authenticate_as_service_role();
select results_eq($$ select owner_id from public.teams where id = '30000000-0000-4000-a000-0000000000b9' $$,
                  array['10000000-0000-4000-a000-000000000011'::uuid], 'the team passes to a member whom the school confirms');
select results_eq($$ select w.author_id, w.author_display::text, w.author_label = pp.pseudonym, w.public_author_label = pp.pseudonym
                     from public.works w join public.profile_private pp on pp.user_id = w.author_id
                     where w.id = '50000000-0000-4000-a000-0000000000b6' $$,
                  $$ values ('10000000-0000-4000-a000-000000000011'::uuid, 'pseudonym', true, true) $$,
                  'and its draft goes on under the pseudonym of the new author, never under a name that person did not choose');
select results_eq($$ select author_id, author_display::text, author_label, public_author_label
                     from public.works where id = '50000000-0000-4000-a000-0000000000b7' $$,
                  $$ values ('10000000-0000-4000-a000-000000000011'::uuid, 'anonymous', null::text, null::text) $$,
                  'a work that schoolmates have read with the name shows no pseudonym: it would give the new author away');
select results_eq($$ select w.author_display::text, w.author_label = pp.pseudonym
                     from public.works w join public.profile_private pp on pp.user_id = w.author_id
                     where w.id = '50000000-0000-4000-a000-0000000000b8' $$,
                  $$ values ('pseudonym', true) $$, 'a work signed with a pseudonym keeps being signed with one');

-- G17 · a team that has everybody takes no application, with a role or without one ---------------------------------------------
insert into public.teams (id, school_id, owner_id, name)
values ('30000000-0000-4000-a000-0000000000ba', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000007', 'Почти полная');  -- dana
insert into public.team_roles (id, team_id, title, slots, filled_count) values
  ('31000000-0000-4000-a000-0000000000ba', '30000000-0000-4000-a000-0000000000ba', 'design', 1, 1),
  ('31000000-0000-4000-a000-0000000000bb', '30000000-0000-4000-a000-0000000000ba', 'code', 1, 0);
select tests.authenticate_as('vol5');
select throws_ok($$ select public.apply_to_team('30000000-0000-4000-a000-0000000000ba', '31000000-0000-4000-a000-0000000000ba') $$,
                 'P0001', 'role_not_open', 'a filled role is refused by its name');
select lives_ok($$ select public.apply_to_team('30000000-0000-4000-a000-0000000000ba') $$, 'while another role is open an application without a role is taken');
select tests.authenticate_as_service_role();
update public.team_roles set filled_count = 1 where id = '31000000-0000-4000-a000-0000000000bb';
select tests.authenticate_as('vol5');
select lives_ok($$ select public.apply_to_team('30000000-0000-4000-a000-0000000000ba') $$, 'asking again gives the application that is already there');
select tests.authenticate_as('timur');
select throws_ok($$ select public.apply_to_team('30000000-0000-4000-a000-0000000000ba') $$, 'P0001', 'team_not_recruiting',
                 'with every role filled nobody applies any more, though the call was never closed');

-- G18 · who reads a report ----------------------------------------------------------------------------------------------------
select tests.authenticate_as('vol5');
insert into public.reports (target_type, target_id, reason, details)
values ('hackathon', '40000000-0000-4000-a000-000000000001', 'bullying', 'Учитель унижает нас на занятиях');
select results_eq($$ select details from public.reports $$, array['Учитель унижает нас на занятиях'], 'whoever reports sees the own report');
select tests.authenticate_as('aru');
select is_empty($$ select id from public.reports $$, 'another student does not');
select tests.authenticate_as('teacher');
select is_empty($$ select id from public.reports $$, 'nor does a teacher of the school: the report may be about that very teacher');
select is_empty($$ update public.reports set status = 'dismissed' returning id $$, 'who cannot close it either');
select tests.authenticate_as('zavuch');
select results_eq($$ select details from public.reports $$, array['Учитель унижает нас на занятиях'], 'the school_admin reads it');
select results_eq($$ update public.reports set status = 'dismissed' returning status::text $$, array['dismissed'], 'and decides about it');
select tests.authenticate_as('admin');
select results_eq($$ select count(*)::int from public.reports $$, array[1], 'so does the platform admin');

-- G19 · file names of a team with students of different ages ------------------------------------------------------------------
select tests.authenticate_as_service_role();
insert into public.teams (id, school_id, owner_id, name)
values ('30000000-0000-4000-a000-0000000000bb', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000007', 'Разные классы');  -- dana, 11
insert into public.team_members (team_id, user_id) values ('30000000-0000-4000-a000-0000000000bb', '10000000-0000-4000-a000-000000000018');      -- s4, 7
insert into public.works (id, type, author_id, school_id, team_id, title, status, visibility, author_display, reviewed_at) values
  ('50000000-0000-4000-a000-0000000000b9', 'project', '10000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-0000000000bb', 'Работа разных классов', 'reviewed', 'public', 'name', now());
insert into public.work_files (id, work_id, uploaded_by, storage_path, file_name, mime_type, size_bytes) values
  ('51000000-0000-4000-a000-0000000000b1', '50000000-0000-4000-a000-0000000000b9', '10000000-0000-4000-a000-000000000007',
   '50000000-0000-4000-a000-0000000000b9/1f8c2a52-6c3e-4c55-9d2f-3a1b7e9c4d10.pdf', 'Отчёт.pdf', 'application/pdf', 1000),
  ('51000000-0000-4000-a000-0000000000b2', '50000000-0000-4000-a000-0000000000b9', '10000000-0000-4000-a000-000000000018',
   '50000000-0000-4000-a000-0000000000b9/2f8c2a52-6c3e-4c55-9d2f-3a1b7e9c4d10.pdf', 'Малышева 7А.pdf', 'application/pdf', 1000);
create function pg_temp.names(p_work jsonb) returns text language sql as $$
  select string_agg(coalesce(f ->> 'file_name', '—'), ', ' order by (f ->> 'position')::int) from jsonb_array_elements(p_work -> 'files') f $$;
grant execute on function pg_temp.names(jsonb) to anon, authenticated;
select tests.clear_authentication();
select results_eq($$ select pg_temp.names(public.showcase_work('50000000-0000-4000-a000-0000000000b9')) $$, array['—, —'],
                  'a guest reads no file name of a team with a young member, though the author signs with a name that may be public');
select tests.authenticate_as('committee');
select results_eq($$ select pg_temp.names(public.get_work('50000000-0000-4000-a000-0000000000b9')) $$, array['—, —'], 'nor does a reader from outside the school');
select tests.authenticate_as('vol5');
select results_eq($$ select pg_temp.names(public.get_work('50000000-0000-4000-a000-0000000000b9')) $$, array['Отчёт.pdf, Малышева 7А.pdf'],
                  'schoolmates read them as before');
select tests.authenticate_as_service_role();
delete from public.team_members where team_id = '30000000-0000-4000-a000-0000000000bb' and user_id = '10000000-0000-4000-a000-000000000018';
select tests.clear_authentication();
select results_eq($$ select pg_temp.names(public.showcase_work('50000000-0000-4000-a000-0000000000b9')) $$, array['—, —'],
                  'the file a young student has added keeps the names closed after that student has left');
select tests.authenticate_as_service_role();
update public.work_files set uploaded_by = null where id = '51000000-0000-4000-a000-0000000000b2';
select tests.clear_authentication();
select results_eq($$ select pg_temp.names(public.showcase_work('50000000-0000-4000-a000-0000000000b9')) $$, array['—, —'],
                  'and after the account is deleted');
select tests.authenticate_as_service_role();
delete from public.work_files where id = '51000000-0000-4000-a000-0000000000b2';
select tests.clear_authentication();
select results_eq($$ select pg_temp.names(public.showcase_work('50000000-0000-4000-a000-0000000000b9')) $$, array['Отчёт.pdf'],
                  'with nobody young in the team and among the uploaders a guest reads the names');
select throws_ok($$ select private.public_file_names_allowed('50000000-0000-4000-a000-0000000000b9') $$, '42501', null, 'the rule itself cannot be asked');

-- G20 · who gets the mark and the certificate of a team's work ------------------------------------------------------------------
select tests.authenticate_as_service_role();
insert into public.teams (id, school_id, owner_id, name)
values ('30000000-0000-4000-a000-0000000000bc', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000007', 'Защита');       -- dana
insert into public.team_members (team_id, user_id) values
  ('30000000-0000-4000-a000-0000000000bc', '10000000-0000-4000-a000-000000000010'),      -- vol3 stays
  ('30000000-0000-4000-a000-0000000000bc', '10000000-0000-4000-a000-000000000011');      -- vol4 is removed by the school
insert into public.works (id, type, author_id, school_id, team_id, title, body, status, visibility, author_display, submitted_at) values
  ('50000000-0000-4000-a000-0000000000ba', 'project', '10000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-0000000000bc', 'Работа, которую защищают', 'т', 'submitted', 'school', 'name', now());
create function pg_temp.got(p_what text) returns text[] language sql as $$        -- who has it, by key
  select coalesce(array_agg(k.key order by k.key), '{}') from (values ('dana'), ('vol3'), ('vol4')) k (key)
  where case p_what
    when 'certificate' then exists (select 1 from public.certificates c
      where c.recipient_id = tests.get_supabase_uid(k.key) and c.work_id = '50000000-0000-4000-a000-0000000000ba')
    else exists (select 1 from public.notifications n where n.user_id = tests.get_supabase_uid(k.key) and n.kind = p_what
      and n.payload ->> 'work_id' = '50000000-0000-4000-a000-0000000000ba') end $$;
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000011', false) $$, 'the school removes a member of the team');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int from public.team_members where team_id = '30000000-0000-4000-a000-0000000000bc' $$, array[3],
                  'who still stands in the team');
select tests.authenticate_as('teacher');
select results_eq($$ select array_length(certificate_codes, 1) from public.review_work('50000000-0000-4000-a000-0000000000ba', 'reviewed', 5::smallint, 'Хорошо', true) $$,
                  array[2], 'the defence gives two certificates');
select tests.authenticate_as_service_role();
select is(pg_temp.got('certificate'), array['dana', 'vol3'], 'to the author and to the member whom the school confirms');
select is(pg_temp.got('work.reviewed'), array['dana', 'vol3'], 'and nobody else reads the mark');

select * from finish();
rollback;
