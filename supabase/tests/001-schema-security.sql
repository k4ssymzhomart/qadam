-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
begin;
select plan(6);
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity), 0, 'RLS is on for every public table');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'private' and c.relkind = 'r' and not c.relrowsecurity), 0, 'RLS is on for private tables too');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.prosecdef
             and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%')),
          0, 'every SECURITY DEFINER function pins search_path');
select set_eq(
  $$ select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') $$,
  array['showcase_works', 'showcase_work', 'showcase_initiatives', 'showcase_initiative', 'showcase_hackathons',
        'verify_certificate', 'coupon_public_info', 'global_search', 'stats', 'email_domain_allowed'],
  'guests can execute exactly the allowlist');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'v'
             and not coalesce((select o.option_value = 'true' from pg_options_to_table(c.reloptions) o
                               where o.option_name = 'security_invoker'), false)),
          0, 'every view is security_invoker');
select ok(not has_function_privilege('authenticated', 'public.prepare_account_deletion(uuid)', 'execute'),
          'account deletion helper is server-only');
select * from finish();
rollback;
