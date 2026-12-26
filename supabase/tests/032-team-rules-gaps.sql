-- Δ4 · P4 · gap fills G4–G7 (PROGRESS.md › P4 › Decisions): what the screens hide is also refused by the database.
begin;
select plan(29);

-- Setup as postgres (ids from supabase/seed.sql). Smart Astana …0001: timur (lead), aru («разработчик»), s1; registered.
-- Eco Coders …0002: dana (lead).
insert into public.team_applications (id, team_id, applicant_id) values
  ('a0000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000018'),   -- s4
  ('a0000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000017');   -- s3
insert into public.works (id, type, author_id, school_id, team_id, title, body, links, status, visibility, author_display, submitted_at) values
  ('50000000-0000-4000-a000-0000000000a1', 'project', '10000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-000000000001', 'Финальные материалы', repeat('т', 120), '[{"url":"https://github.com/a/b"}]', 'submitted', 'school', 'pseudonym', now()),
  ('50000000-0000-4000-a000-0000000000a2', 'project', '10000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-000000000001', 'Другая работа команды', repeat('т', 120), '[{"url":"https://github.com/a/b"}]', 'submitted', 'school', 'pseudonym', now()),
  ('50000000-0000-4000-a000-0000000000a3', 'project', '10000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001',
   '30000000-0000-4000-a000-000000000002', 'Черновик Eco Coders', null, '[]', 'draft', 'private', 'name', null),
  ('50000000-0000-4000-a000-0000000000a4', 'project', '10000000-0000-4000-a000-000000000015', '00000000-0000-4000-a000-000000000001',
   null, 'Личный черновик s1', null, '[]', 'draft', 'private', 'name', null);

-- G2 · a lead can point a member at any role id; removing that member must not touch another team's role
insert into public.team_roles (id, team_id, title, slots, filled_count, is_open)
values ('31000000-0000-4000-a000-0000000000b1', '30000000-0000-4000-a000-000000000002', 'дизайнер', 1, 1, false);
select tests.authenticate_as('timur');
update public.team_members set team_role_id = '31000000-0000-4000-a000-0000000000b1'
where team_id = '30000000-0000-4000-a000-000000000001' and user_id = '10000000-0000-4000-a000-000000000015';
delete from public.team_members where team_id = '30000000-0000-4000-a000-000000000001' and user_id = '10000000-0000-4000-a000-000000000015';
select results_eq($$ select filled_count::int, is_open from public.team_roles where id = '31000000-0000-4000-a000-0000000000b1' $$,
                  $$ values (1, false) $$, 'removing a member never reopens the role of another team');
select tests.authenticate_as_service_role();
insert into public.team_members (team_id, user_id) values ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000015');

-- G6 · which work a team handed in, and when
update public.hackathon_teams set submission_work_id = '50000000-0000-4000-a000-0000000000a1', submitted_at = now()
where team_id = '30000000-0000-4000-a000-000000000001';
select tests.authenticate_as('s4');
select results_eq($$ select team_id from public.hackathon_teams $$,
                  array['30000000-0000-4000-a000-000000000001'::uuid], 'schoolmates see which teams take part');
select throws_ok($$ select submission_work_id from public.hackathon_teams $$, '42501', null, 'schoolmates cannot read which work it is');
select throws_ok($$ select submitted_at from public.hackathon_teams $$, '42501', null, 'nor when it was handed in: the time leads to the work');
select throws_ok($$ select updated_at from public.hackathon_teams $$, '42501', null, 'the time of the last change says the same');
select throws_ok($$ select registered_by from public.hackathon_teams $$, '42501', null, 'nor who pressed the button');
select is_empty($$ select * from public.hackathon_submissions('40000000-0000-4000-a000-000000000001') $$,
                'the function tells a schoolmate nothing');
select tests.authenticate_as('aru');
select results_eq($$ select work_id, submitted_at from public.hackathon_submissions('40000000-0000-4000-a000-000000000001') $$,
                  $$ values ('50000000-0000-4000-a000-0000000000a1'::uuid, now()) $$, 'a member of the team finds the final materials');
select tests.authenticate_as('teacher');
select results_eq($$ select work_id, submitted_at from public.hackathon_submissions('40000000-0000-4000-a000-000000000001') $$,
                  $$ values ('50000000-0000-4000-a000-0000000000a1'::uuid, now()) $$, 'so does the organising school');
select tests.authenticate_as_service_role();
update public.hackathon_teams set submission_work_id = null where team_id = '30000000-0000-4000-a000-000000000001';
select tests.authenticate_as('teacher');
select results_eq($$ select team_id, work_id from public.hackathon_submissions('40000000-0000-4000-a000-000000000001') $$,
                  $$ values ('30000000-0000-4000-a000-000000000001'::uuid, null::uuid) $$, 'when the work is gone the hand-in still counts');
select tests.authenticate_as_service_role();
update public.hackathon_teams set submission_work_id = '50000000-0000-4000-a000-0000000000a1'
where team_id = '30000000-0000-4000-a000-000000000001';
select tests.clear_authentication();
select throws_ok($$ select * from public.hackathon_submissions('40000000-0000-4000-a000-000000000001') $$, '42501', null,
                 'guests cannot call it');

-- G5 · final materials stay handed in
select tests.authenticate_as('timur');
select throws_ok($$ select public.withdraw_work('50000000-0000-4000-a000-0000000000a1') $$, 'P0001', 'not_withdrawable',
                 'final materials cannot be withdrawn');
select results_eq($$ select public.withdraw_work('50000000-0000-4000-a000-0000000000a2')::text $$, array['draft'],
                  'any other submitted work still can');

-- G4 · members are fixed after the start
select tests.authenticate_as_service_role();
update public.hackathons set status = 'in_progress' where id = '40000000-0000-4000-a000-000000000001';
select tests.authenticate_as('timur');
select throws_ok($$ select public.decide_application('a0000000-0000-4000-a000-000000000001', true) $$, 'P0001', 'team_frozen',
                 'nobody is accepted after the start');
select throws_ok($$ delete from public.team_members where team_id = '30000000-0000-4000-a000-000000000001'
                      and user_id = '10000000-0000-4000-a000-000000000005' $$, 'P0001', 'team_frozen', 'nobody is removed');
select is_empty($$ delete from public.teams where id = '30000000-0000-4000-a000-000000000001' returning id $$, 'the team is not deleted');
select results_eq($$ select public.decide_application('a0000000-0000-4000-a000-000000000001', false)::text $$, array['declined'],
                  'an application can still be declined');
select tests.authenticate_as('aru');
select throws_ok($$ delete from public.team_members where user_id = auth.uid() and team_id = '30000000-0000-4000-a000-000000000001' $$,
                 'P0001', 'team_frozen', 'nobody leaves');
select tests.authenticate_as('s4');
select throws_ok($$ select public.apply_to_team('30000000-0000-4000-a000-000000000001') $$, 'P0001', 'team_frozen', 'nobody applies');
select tests.authenticate_as('timur');
select lives_ok($$ select public.transfer_team_ownership('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000015') $$,
                'the lead can still be handed over');
select tests.authenticate_as_service_role();
select lives_ok($$ delete from public.team_members where team_id = '30000000-0000-4000-a000-000000000001'
                     and user_id = '10000000-0000-4000-a000-000000000005' $$, 'the server (account deletion) still removes a member');

-- G7 · «Не наш ученик»
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000017', false) $$, 'the school removes s3');
select tests.authenticate_as('dana');
select throws_ok($$ select public.decide_application('a0000000-0000-4000-a000-000000000002', true) $$, 'P0002', 'application_not_found',
                 'a removed account is not accepted into a team');
select tests.authenticate_as_service_role();
insert into public.team_members (team_id, user_id) values ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000015');
select tests.authenticate_as('s1');
select results_eq($$ select id from public.works where id = '50000000-0000-4000-a000-0000000000a3' $$,
                  array['50000000-0000-4000-a000-0000000000a3'::uuid], 'a teammate reads the draft of the team');
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.verify_student_membership('10000000-0000-4000-a000-000000000015', false) $$, 'the school removes s1');
select tests.authenticate_as('s1');
select is_empty($$ select id from public.works where id = '50000000-0000-4000-a000-0000000000a3' $$, 'a removed teammate no longer does');
select results_eq($$ select private.can_view_work('50000000-0000-4000-a000-0000000000a3'), private.can_edit_work('50000000-0000-4000-a000-0000000000a3'),
                           private.can_edit_work('50000000-0000-4000-a000-0000000000a4') $$,
                  $$ values (false, false, true) $$, 'files follow the same rule; own works stay');
select throws_ok($$ select public.set_work_visibility('50000000-0000-4000-a000-0000000000a3', 'public') $$, '42501', 'forbidden',
                 'nor changes who sees the work of the team');
select tests.authenticate_as('zavuch');
select public.verify_student_membership('10000000-0000-4000-a000-000000000015', true);
select tests.authenticate_as('s1');
select results_eq($$ select private.can_edit_work('50000000-0000-4000-a000-0000000000a3') $$, array[true], 'verifying again brings the team back');

select * from finish();
rollback;
