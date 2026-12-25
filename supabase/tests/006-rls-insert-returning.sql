-- P1 platform fix (PROGRESS.md › Platform and tooling fixes): supabase-js `.insert().select()` sends
-- INSERT … RETURNING, and Postgres checks the new row against the SELECT policies before the row exists,
-- so a creator's own new row must be visible through a direct row predicate, not only through a helper
-- that reads the same table (found by `pnpm smoke:rls` on the real local stack).
begin;
select plan(3);
select tests.authenticate_as('teacher');
select lives_ok($$ insert into public.initiatives (title, starts_at, ends_at, capacity)
                   values ('Returning test', now() + interval '2 days', now() + interval '2 days 2 hours', 10) returning id $$,
                'a verified teacher reads back a new draft initiative');
select tests.authenticate_as('aru');
select lives_ok($$ insert into public.initiatives (title, starts_at, ends_at)
                   values ('Student proposal', now() + interval '3 days', now() + interval '3 days 2 hours') returning id $$,
                'a verified student reads back a new proposal');
select lives_ok($$ insert into public.teams (name, visibility) values ('Private team', 'private') returning id $$,
                'a student reads back a new private team');
select * from finish();
rollback;
