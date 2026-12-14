-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(8);
select tests.authenticate_as('s1');
select throws_ok($$ update public.works set status = 'reviewed' where id = '50000000-0000-4000-a000-000000000003' $$, '42501', null,
                 'students cannot write status');
select tests.authenticate_as('teacher');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000003', 'needs_revision') $$, 'P0001',
                 'comment_required', '«Нужна доработка» needs a comment');
select results_eq($$ select status::text from public.review_work('50000000-0000-4000-a000-000000000003', 'needs_revision', null, 'Добавьте выводы') $$,
                  array['needs_revision'], 'teacher sends the work back');
select tests.authenticate_as('s1');
select lives_ok($$ update public.works set summary = summary || ' Выводы добавлены.' where id = '50000000-0000-4000-a000-000000000003' $$,
                'author edits while in needs_revision');
select results_eq($$ select public.submit_work('50000000-0000-4000-a000-000000000003')::text $$, array['submitted'], 'resubmission');
select tests.authenticate_as('teacher');
select results_eq($$ select status::text from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 4::smallint, 'Хорошо') $$,
                  array['reviewed'], '«Проверено» with a grade');
select tests.authenticate_as_service_role();
select throws_ok($$ update public.works set status = 'draft' where id = '50000000-0000-4000-a000-000000000002' $$, 'P0001',
                 'invalid_transition', 'even the service role cannot jump reviewed -> draft');
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int from public.school_works() where author_id is not null and author_display <> 'name' $$,
                  array[0], 'school feed never exposes author_id for pseudonymous or anonymous works');
select * from finish();
rollback;
