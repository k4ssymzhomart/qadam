-- Pre-test hook. Runs first (files run in alphabetical order) and is NOT rolled back.
-- Source: Supabase docs "Advanced pgTAP Testing" > "Creating a pre-test hook" (installs pgTAP, dbdev and the
-- Basejump supabase_test_helpers 0.0.6 that provide tests.create_supabase_user / tests.authenticate_as / …).
-- Requires a LOCAL Supabase stack (`supabase start`) with network access to api.database.dev. Never run on production.
-- The apiKey below is database.dev's public anon key, published in the Supabase docs; it is not a secret.

create extension if not exists pgtap with schema extensions;

create extension if not exists http with schema extensions;
create extension if not exists pg_tle;
drop extension if exists "supabase-dbdev";
select pgtle.uninstall_extension_if_exists('supabase-dbdev');
select
    pgtle.install_extension(
        'supabase-dbdev',
        resp.contents ->> 'version',
        'PostgreSQL package manager',
        resp.contents ->> 'sql'
    )
from extensions.http(
    (
        'GET',
        'https://api.database.dev/rest/v1/'
        || 'package_versions?select=sql,version'
        || '&package_name=eq.supabase-dbdev'
        || '&order=version.desc'
        || '&limit=1',
        array[
            ('apiKey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhtdXB0cHBsZnZpaWZyYndtbXR2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE2ODAxMDczNzIsImV4cCI6MTk5NTY4MzM3Mn0.z2CN0mvO2No8wSi46Gw59DFGCTJrzM0AQKsu_5k134s')::extensions.http_header
        ],
        null,
        null
    )
) x,
lateral (
    select
        ((row_to_json(x) -> 'content') #>> '{}')::json -> 0
) resp(contents);
create extension "supabase-dbdev";
select dbdev.install('supabase-dbdev');
drop extension if exists "supabase-dbdev";
create extension "supabase-dbdev";

select dbdev.install('basejump-supabase_test_helpers');
create extension if not exists "basejump-supabase_test_helpers" version '0.0.6';

-- Re-grant EXECUTE on test tooling for the API roles the tests impersonate (local test database only).
-- Explicit begin/commit: some runners send a file as one message, where a later `rollback` would undo these grants.
begin;
grant execute on all functions in schema extensions to public;
grant usage on schema tests to anon, authenticated, service_role;
grant execute on all functions in schema tests to anon, authenticated, service_role;
commit;

-- Always-green check that the hook ran.
begin;
select plan(1);
select ok(true, 'pre-test hook completed');
select * from finish();
rollback;
