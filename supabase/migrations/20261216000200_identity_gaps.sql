-- P2 gaps: US-AUTH-07 / docs/02 §7.2 (institution card before onboarding completes, no guest RPC) and US-ADM-06 (revoke a code)
create or replace function public.check_committee_invite(p_invite_code text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.onboarded_at is not null) then
    raise exception 'already_onboarded' using errcode = 'P0001';
  end if;
  perform private.check_rate_limit('complete_onboarding', 10, 3600);   -- shared with onboarding: slows code guessing
  select ci.institution_name into v_name from public.committee_invites ci
  where ci.code_hash = private.sha256_hex(upper(btrim(coalesce(p_invite_code, ''))))
    and ci.revoked_at is null and ci.expires_at > now() and ci.used_count < ci.max_uses;
  return v_name;   -- null = invalid, expired or used up (no raise: a raise would roll back the limiter row)
end $$;

create or replace function public.revoke_committee_invite(p_invite_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.committee_invites set revoked_at = coalesce(revoked_at, now()) where id = p_invite_id;
  if not found then raise exception 'invite_invalid' using errcode = 'P0001'; end if;
  perform private.audit('committee.invite_revoke', 'committee_invites', p_invite_id::text);
end $$;

revoke execute on function public.check_committee_invite(text), public.revoke_committee_invite(uuid) from public, anon;
grant execute on function public.check_committee_invite(text), public.revoke_committee_invite(uuid) to authenticated, service_role;
