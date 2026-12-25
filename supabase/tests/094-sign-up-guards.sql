-- US-AUTH-03 (20261224000200): no password sign-in in the first seconds after a letter has confirmed the address, and no
-- account with so much data that its cookies cannot be sent
begin;
select plan(9);

create function pg_temp.sign_in(p_user uuid, p_method text) returns uuid language plpgsql as $$
declare v_session uuid := gen_random_uuid();
begin
  insert into auth.sessions (id, user_id, created_at, updated_at) values (v_session, p_user, now(), now());
  insert into auth.mfa_amr_claims (id, session_id, created_at, updated_at, authentication_method)
    values (gen_random_uuid(), v_session, now(), now(), p_method);
  return v_session;
end $$;
select set_config('t.aru', (select id::text from auth.users where email = 'aru@binom.test'), true),
       set_config('t.dana', (select id::text from auth.users where email = 'dana@binom.test'), true);
delete from auth.sessions where user_id in (current_setting('t.aru')::uuid, current_setting('t.dana')::uuid);

-- Confirmed by the admin: no letter, so the password works at once
update auth.users set email_confirmed_at = now() where id = current_setting('t.aru')::uuid;
select lives_ok($$select pg_temp.sign_in(current_setting('t.aru')::uuid, 'password')$$, 'confirmed by the admin: the password works');

-- Confirmed by a letter: its session comes with the confirmation
select lives_ok($$select pg_temp.sign_in(current_setting('t.aru')::uuid, 'otp')$$, 'the letter signs in');
select throws_ok($$select pg_temp.sign_in(current_setting('t.aru')::uuid, 'password')$$, '42501', 'password_on_hold', 'then a password waits');
select lives_ok($$select pg_temp.sign_in(current_setting('t.aru')::uuid, 'oauth')$$, 'Google does not');
select lives_ok($$select pg_temp.sign_in(current_setting('t.dana')::uuid, 'password')$$, 'nor does anybody else');
update auth.users set email_confirmed_at = now() - interval '16 seconds' where id = current_setting('t.aru')::uuid;
select lives_ok($$select pg_temp.sign_in(current_setting('t.aru')::uuid, 'password')$$, 'after 15 seconds the password works');

-- Metadata
create function pg_temp.sign_up(p_data jsonb) returns void language sql as $$
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
    values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
            gen_random_uuid() || '@example.test', p_data)
$$;
select throws_ok($$select pg_temp.sign_up(jsonb_build_object('x', repeat('x', 2048)))$$, '22001', 'metadata_too_large', '2 kB are refused');
select lives_ok($$select pg_temp.sign_up(jsonb_build_object('full_name', repeat('Ж', 100), 'picture', repeat('x', 1000)))$$,
  'what Google sends is not');
select lives_ok($$select pg_temp.sign_up(null)$$, 'nor is nothing');

select * from finish();
rollback;
