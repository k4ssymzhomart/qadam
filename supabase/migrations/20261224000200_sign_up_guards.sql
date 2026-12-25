-- US-AUTH-03: nobody signs in with a password in the first seconds after a letter has confirmed the address.
-- Auth stores the first password of an address that is not confirmed yet, whoever typed it. The app replaces a password
-- that was not chosen in the browser that confirms (src/features/auth/first-password.ts), but it can do so only once
-- Auth has confirmed the address. Without this trigger a stranger who keeps trying gets a session in between, and its
-- token goes on working until it expires. Auth commits the confirmation together with the session of the letter ('otp'),
-- so no attempt can come before the check. An address that the admin confirms has no such session and is not held.
create or replace function private.hold_password_sign_in()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1
    from auth.sessions s
    join auth.users u on u.id = s.user_id
    join auth.sessions proven on proven.user_id = s.user_id
    join auth.mfa_amr_claims c on c.session_id = proven.id and c.authentication_method = 'otp'
    where s.id = new.session_id and u.email_confirmed_at > now() - interval '15 seconds'
  ) then
    raise exception 'password_on_hold' using errcode = '42501';
  end if;
  return null;
end $$;

create trigger hold_password_sign_in after insert on auth.mfa_amr_claims
  for each row when (new.authentication_method = 'password') execute function private.hold_password_sign_in();

-- Whoever signs up can hand Auth any amount of data about the account, straight at its API. It travels in every token, so
-- 4 kB of it make a cookie that no server accepts: somebody could lock the owner of an address out before they ever sign
-- up. The app sends two short fields, Google about 500 bytes.
create or replace function private.refuse_large_metadata()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'metadata_too_large' using errcode = '22001';
end $$;

create trigger refuse_large_metadata before insert on auth.users
  for each row when (octet_length(new.raw_user_meta_data::text) > 2048) execute function private.refuse_large_metadata();
