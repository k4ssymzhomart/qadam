-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 01/14 · extensions, schemas, default privileges, utilities
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
comment on schema private is 'Not exposed through the Data API: RLS helpers, SECURITY DEFINER internals, secrets.';
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- Least privilege for everything `postgres` creates from here on.
-- Functions are re-granted explicitly in 20261215001300_api_surface.sql.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema private revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;

-- Utilities ---------------------------------------------------------------
create or replace function private.text_array_to_text(p text[])
returns text language sql immutable parallel safe set search_path = ''
as $$ select coalesce(pg_catalog.array_to_string(p, ' '), '') $$;
comment on function private.text_array_to_text(text[]) is
  'IMMUTABLE wrapper: array_to_string is STABLE and cannot be used in generated columns.';

create or replace function private.normalize_tags(p text[])
returns text[] language sql immutable parallel safe set search_path = ''
as $$
  select coalesce(array_agg(t order by pos), '{}')
  from (
    select lower(btrim(x)) as t, min(pos) as pos
    from unnest(coalesce(p, '{}'::text[])) with ordinality as u(x, pos)
    where btrim(x) <> '' and char_length(btrim(x)) <= 40
    group by lower(btrim(x))
  ) s
$$;

create or replace function private.random_base32(p_len int)
returns text language plpgsql volatile set search_path = ''
as $$
declare
  v_alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';  -- Crockford: no I, L, O, U
  v_bytes bytea := extensions.gen_random_bytes(p_len);
  v_out text := '';
begin
  for i in 0 .. p_len - 1 loop
    v_out := v_out || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);  -- 256 % 32 = 0: no modulo bias
  end loop;
  return v_out;
end $$;

create or replace function private.random_token(p_bytes int default 16)
returns text language sql volatile set search_path = ''
as $$
  select rtrim(translate(replace(encode(extensions.gen_random_bytes(p_bytes), 'base64'), E'\n', ''), '+/', '-_'), '=')
$$;

create or replace function private.sha256_hex(p text)
returns text language sql immutable parallel safe set search_path = ''
as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

-- L6: one person = one coupon, also across Gmail dot/plus aliases.
create or replace function private.canonical_email(p_email text)
returns text language sql immutable parallel safe set search_path = ''
as $$
  with e as (select lower(btrim(p_email)) as v)
  select case
    when v is null or position('@' in v) = 0 then null
    when split_part(v, '@', 2) in ('gmail.com', 'googlemail.com')
      then replace(split_part(split_part(v, '@', 1), '+', 1), '.', '') || '@gmail.com'
    else split_part(split_part(v, '@', 1), '+', 1) || '@' || split_part(v, '@', 2)
  end
  from e
$$;

create or replace function private.try_uuid(p text)
returns uuid language sql immutable parallel safe set search_path = ''
as $$ select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end $$;

create or replace function private.escape_like(p text)
returns text language sql immutable parallel safe set search_path = ''
as $$ select replace(replace(replace(coalesce(p, ''), '\', '\\'), '%', '\%'), '_', '\_') $$;

-- Prefix (type-ahead) tsquery from free text: "эко суб" -> 'эко':* & 'суб':*
create or replace function private.prefix_tsquery(p text)
returns tsquery language sql immutable parallel safe set search_path = ''
as $$
  select case when count(*) = 0 then null
    else to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' & ')) end
  from (
    select regexp_replace(w, '[''\\:&|!()<>*]', '', 'g') as w
    from regexp_split_to_table(lower(left(coalesce(p, ''), 100)), '\s+') as w
  ) t
  where w <> ''
$$;

-- Accepts "qdm 7f3k-9x2m", "QDM7F3K9X2M", "7F3K9X2M"; maps I/L -> 1 and O -> 0 (Crockford decoding).
create or replace function private.normalize_certificate_code(p text)
returns text language sql immutable parallel safe set search_path = ''
as $$
  with c as (select translate(upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')), 'ILO', '110') as v)
  select case
    when v ~ '^QDM[0-9A-HJKMNP-TV-Z]{8}$' then 'QDM-' || substr(v, 4, 4) || '-' || substr(v, 8, 4)
    when v ~ '^[0-9A-HJKMNP-TV-Z]{8}$' then 'QDM-' || substr(v, 1, 4) || '-' || substr(v, 5, 4)
  end
  from c
$$;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;
