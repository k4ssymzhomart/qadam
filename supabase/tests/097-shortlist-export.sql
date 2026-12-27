-- P5 gap fill G15 (PROGRESS.md › P5 › Decisions): the list of a committee as one file. All views of it are noted, or none.
begin;
select plan(15);
-- 52 open students, all on the list of the committee member
select tests.authenticate_as_service_role();
select tests.create_supabase_user('list' || n) from generate_series(1, 52) n;
reset role;
set local session_replication_role = replica;
update public.profiles p set role = 'student', display_name = 'Ученик ' || n, grade = 10, onboarded_at = now(), school_verified_at = now(),
  school_verified_via = 'staff', committee_visible = true, school_id = '00000000-0000-4000-a000-000000000001'
from generate_series(1, 52) n where p.id = tests.get_supabase_uid('list' || n);
update public.profile_private pp set first_name = 'Имя' || n, last_name = 'Фамилия' || n
from generate_series(1, 52) n where pp.user_id = tests.get_supabase_uid('list' || n);
insert into public.shortlists (owner_id, student_id, note, created_at)
select tests.get_supabase_uid('committee'), tests.get_supabase_uid('list' || n), 'заметка ' || n, now() + n * interval '1 second'
from generate_series(1, 52) n;
set local session_replication_role = origin;
select set_config('t.views', (select count(*)::text from public.audit_log where action = 'committee.view_student'), true);
create function pg_temp.views() returns int language sql as $$
  select count(*)::int - current_setting('t.views')::int from public.audit_log where action = 'committee.view_student' $$;
create function pg_temp.used() returns int language sql as $$
  select coalesce(sum(hits), 0)::int from private.rate_limits where action = 'committee_student_detail' $$;
create function pg_temp.set_used(v int) returns void language sql as $$
  insert into private.rate_limits (user_id, action, window_start, hits)
  values (tests.get_supabase_uid('committee'), 'committee_student_detail', to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), v)
  on conflict (user_id, action, window_start) do update set hits = excluded.hits $$;

select pg_temp.set_used(280);
select tests.authenticate_as('committee');
select throws_ok($$ select * from public.committee_shortlist_detail() $$, 'PT429', 'rate_limited', '280 of 300 used and fifty on the list: refused');
reset role;
select is(pg_temp.views(), 0, '… no student reads about a view, because there is no file');
select is(pg_temp.used(), 280, '… and the twenty that are left are still left');

select pg_temp.set_used(250);
select tests.authenticate_as('committee');
create temp table file as select row_number() over () as at, * from public.committee_shortlist_detail();
select is((select count(*)::int from file), 50, 'with 250 used the fifty fit');
select is((select note from file where at = 1), 'заметка 52', 'the last star comes first');
select is((select student ->> 'full_name' from file where at = 1), 'Фамилия52 Имя52', '… with its own note');
select is((select note from file where at = 50), 'заметка 3', 'the fiftieth is the last');
reset role;
select is(pg_temp.views(), 50, 'each of them reads about one view');
select is(pg_temp.used(), 300, 'and the hour is used up');

-- somebody who is not open any more takes no place among the fifty
select pg_temp.set_used(0);
set local session_replication_role = replica;
update public.profiles set committee_visible = false where id = tests.get_supabase_uid('list52');
set local session_replication_role = origin;
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int, min(note), bool_or(note = 'заметка 52') from public.committee_shortlist_detail() $$,
                  $$ values (50, 'заметка 10', false) $$, 'who is hidden now is left out');
reset role;
select is(pg_temp.views(), 100, '… and has no view');

select tests.authenticate_as('teacher');
select throws_ok($$ select * from public.committee_shortlist_detail() $$, '42501', 'forbidden', 'not for a teacher');
select tests.authenticate_as('s1');
select throws_ok($$ select * from public.committee_shortlist_detail() $$, '42501', 'forbidden', 'not for a student');
select tests.authenticate_as('admin');
select is((select count(*)::int from public.committee_shortlist_detail()), 0, 'the admin has a list of their own: an empty one');
select tests.clear_authentication();
select throws_ok($$ select * from public.committee_shortlist_detail() $$, '42501', null, 'not for a guest');
select * from finish();
rollback;
