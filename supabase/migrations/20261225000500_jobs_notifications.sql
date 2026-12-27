-- Δ7 · P7 · scheduled jobs, Telegram batch claiming, hackathon finish (docs/03 §6.7 Δ7) [F5.2, F6.2, F4.1]
-- Dated after the newest file (P3 ruling), not 20261220000100. Gap fill G1 (PROGRESS.md › P7 › Decisions) stands in finish_hackathon.

-- 1. Scheduled-task bookkeeping (§12.7) ------------------------------------------------------------
create table private.job_runs (
  task text primary key check (task ~ '^[a-z0-9_]{1,40}$'),
  last_run_at timestamptz not null
);
alter table private.job_runs enable row level security;   -- test 001: every private table has RLS; no policies, no grants

-- True at most once per p_every: repeated or overlapping scheduler ticks are harmless.
create or replace function public.claim_job(p_task text, p_every interval)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_claimed boolean;
begin
  if p_task is null or p_task !~ '^[a-z0-9_]{1,40}$' or p_every is null or p_every <= interval '0' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  insert into private.job_runs as j (task, last_run_at) values (p_task, now())
  on conflict (task) do update set last_run_at = excluded.last_run_at
    where j.last_run_at <= now() - p_every
  returning true into v_claimed;
  return coalesce(v_claimed, false);
end $$;

-- 2. Job-created notifications reuse private.notify (Telegram eligibility and mutes live in one place) -----
create or replace function public.enqueue_notifications(p_user_ids uuid[], p_kind text, p_payload jsonb, p_link text)
returns int language plpgsql security definer set search_path = ''
as $$
declare v_n int := 0; r record;
begin
  if p_kind is null or p_kind !~ '^[a-z_]+\.[a-z_]+$'
     or (p_payload is not null and jsonb_typeof(p_payload) <> 'object')
     or (p_link is not null and (p_link !~ '^/' or char_length(p_link) > 300)) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  for r in select distinct t.uid from unnest(coalesce(p_user_ids, '{}'::uuid[])) as t(uid)
           join public.profiles p on p.id = t.uid loop
    perform private.notify(r.uid, p_kind, coalesce(p_payload, '{}'::jsonb), p_link);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- 3. Telegram claim (§12.5). The clock can be pinned for tests with `set local qadam.now = '<timestamptz>'`.
create or replace function private.telegram_now()
returns timestamptz language sql stable set search_path = ''
as $$ select coalesce(nullif(current_setting('qadam.now', true), '')::timestamptz, now()) $$;

create or replace function private.is_quiet_hours(p_at timestamptz)
returns boolean language sql stable set search_path = ''
as $$ select extract(hour from (p_at at time zone 'Asia/Almaty')) >= 22 or extract(hour from (p_at at time zone 'Asia/Almaty')) < 8 $$;

create or replace function public.claim_telegram_batch(p_limit int default 50)
returns table (notification_id uuid, user_id uuid, kind text, payload jsonb, link text, chat_id bigint, locale text,
               role public.app_role)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_now timestamptz := private.telegram_now();
  v_quiet boolean := private.is_quiet_hours(private.telegram_now());
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  -- a) Pending rows that must never reach Telegram become 'skipped'.
  update public.notifications n set telegram_status = 'skipped'
  where n.id in (
    select x.id
    from public.notifications x
    left join public.telegram_links tl on tl.user_id = x.user_id
    left join public.profile_private pp on pp.user_id = x.user_id
    where x.telegram_status = 'pending'
      and (x.created_at < v_now - interval '48 hours'                                   -- stale news
        or x.kind in ('report.resolved', 'hours.dispute')                               -- in-app only (§12.2)
        or (x.kind = 'initiative.reminder' and x.payload ->> 'starts_at' ~ '^\d{4}-\d{2}-\d{2}'
            and (x.payload ->> 'starts_at')::timestamptz <= v_now)                      -- the event already started
        or tl.user_id is null or tl.is_blocked                                          -- unlinked or blocked since
        or coalesce(pp.notification_prefs ->> 'telegram', 'true') = 'false'             -- Telegram switched off since
        or coalesce(pp.notification_prefs -> 'telegram_muted', '[]'::jsonb) ? x.kind)   -- kind muted since
    for update of x skip locked);

  -- b) Claim: oldest first; concurrent flushes never take the same row.
  return query
  with picked as (
    select n.id
    from public.notifications n
    where n.telegram_status = 'pending'
      and n.kind not in ('initiative.new', 'team.recruiting', 'hackathon.registration_open',
                         'membership.requested', 'consent.requested')           -- the daily batch task sends these
      and (not v_quiet or (n.kind = 'report.new' and n.payload ->> 'reason' = 'bullying'))
      and not (n.kind = 'work.submitted' and (
            select count(*) from public.notifications s
            where s.user_id = n.user_id and s.kind = 'work.submitted' and s.telegram_status = 'sent'
              and s.telegram_sent_at > v_now - interval '1 hour') >= 3)          -- over 3 an hour: wait, then go out merged
    order by n.created_at
    limit v_limit
    for update of n skip locked
  ), claimed as (
    update public.notifications n set telegram_status = 'sent', telegram_sent_at = v_now
    from picked p
    where n.id = p.id
    returning n.id, n.user_id, n.kind, n.payload, n.link, n.created_at
  )
  select c.id, c.user_id, c.kind, c.payload, c.link, tl.chat_id, pr.locale, pr.role
  from claimed c
  join public.telegram_links tl on tl.user_id = c.user_id
  join public.profiles pr on pr.id = c.user_id
  order by c.user_id, c.created_at;
end $$;

-- 4. Finish a hackathon: places 1–3, hackathon + award certificates (US-HACK-05) ----------------------
-- p_places = {"1": "<team_id>", "2": "<team_id>", "3": "<team_id>"}; every key optional; a placed team must be
-- registered for this hackathon with a final submission. Idempotent: a repeat with the same places issues nothing.
create or replace function public.finish_hackathon(p_hackathon_id uuid, p_places jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_h public.hackathons;
  v_places jsonb := '{}'::jsonb;
  v_stored jsonb;
  v_team uuid;
  v_extra uuid[];
  v_before int;
  v_after int;
  v_cert public.certificates;
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_h from public.hackathons where id = p_hackathon_id for update;
  if not found then raise exception 'hackathon_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_staff_of(v_h.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_h.status not in ('judging', 'finished') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;

  if p_places is not null and jsonb_typeof(p_places) <> 'object' then raise exception 'invalid_input' using errcode = '22023'; end if;
  for r in select e.key, e.value from jsonb_each(coalesce(p_places, '{}'::jsonb)) e loop
    if r.key not in ('1', '2', '3') or jsonb_typeof(r.value) <> 'string' then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_team := private.try_uuid(r.value #>> '{}');
    if v_team is null
       or exists (select 1 from jsonb_each_text(v_places) x where x.value = v_team::text)      -- one place per team
       or not exists (select 1 from public.hackathon_teams ht
                      where ht.hackathon_id = v_h.id and ht.team_id = v_team and ht.submitted_at is not null) then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_places := v_places || jsonb_build_object(r.key, v_team::text);
  end loop;

  select coalesce(jsonb_object_agg(ht.rank::text, ht.team_id::text), '{}'::jsonb) into v_stored
  from public.hackathon_teams ht where ht.hackathon_id = v_h.id and ht.rank is not null;
  if v_h.status = 'finished' and v_stored <> '{}'::jsonb and v_stored <> v_places then
    raise exception 'invalid_transition' using errcode = 'P0001';                              -- results are final
  end if;

  select count(*) into v_before from public.certificates c where c.hackathon_id = v_h.id;
  if v_stored is distinct from v_places then
    update public.hackathon_teams set rank = null where hackathon_id = v_h.id and rank is not null;
    update public.hackathon_teams ht set rank = e.key::smallint
    from jsonb_each_text(v_places) e
    where ht.hackathon_id = v_h.id and ht.team_id = e.value::uuid;
  end if;
  if v_h.status = 'judging' then
    update public.hackathons set status = 'finished' where id = v_h.id;                      -- guard: judging -> finished
  end if;

  v_extra := case when v_h.partner_id is null then '{}'::uuid[] else array[v_h.partner_id] end;
  for r in select distinct tm.user_id
           from public.hackathon_teams ht
           join public.team_members tm on tm.team_id = ht.team_id
           join public.teams t on t.id = ht.team_id
           join public.profiles p on p.id = tm.user_id and p.role = 'student'
             and p.school_id = t.school_id and p.school_verified_at is not null       -- G1 (N8, N9): still confirmed by the team's school
           where ht.hackathon_id = v_h.id and ht.submitted_at is not null loop
    perform private.issue_certificate('hackathon', r.user_id, v_h.school_id, v_h.title, v_uid,
      p_hackathon => v_h.id, p_extra_partners => v_extra);
  end loop;
  for r in select distinct on (tm.user_id) tm.user_id, ht.rank
           from public.hackathon_teams ht
           join public.team_members tm on tm.team_id = ht.team_id
           join public.teams t on t.id = ht.team_id
           join public.profiles p on p.id = tm.user_id and p.role = 'student'
             and p.school_id = t.school_id and p.school_verified_at is not null       -- G1 (N8, N9): still confirmed by the team's school
           where ht.hackathon_id = v_h.id and ht.rank between 1 and 3
           order by tm.user_id, ht.rank loop
    v_cert := private.issue_certificate('award', r.user_id, v_h.school_id, v_h.title, v_uid,
      p_hackathon => v_h.id, p_extra_partners => v_extra);
    if not (v_cert.snapshot ? 'place') then
      update public.certificates set snapshot = snapshot || jsonb_build_object('place', r.rank) where id = v_cert.id;
    end if;
  end loop;
  select count(*) into v_after from public.certificates c where c.hackathon_id = v_h.id;

  if v_h.status = 'judging' or v_after > v_before or v_stored is distinct from v_places then
    perform private.audit('hackathon.status', 'hackathons', v_h.id::text, v_h.school_id,
      jsonb_build_object('from', v_h.status, 'to', 'finished', 'places', v_places, 'issued', v_after - v_before));
  end if;
  return jsonb_build_object('status', 'finished', 'places', v_places, 'certificates', v_after, 'issued', v_after - v_before);
end $$;

-- 5. Grants (§7.5, §7.7): server-only jobs for the secret key; finish_hackathon for signed-in staff ------
revoke execute on function public.claim_job(text, interval), public.enqueue_notifications(uuid[], text, jsonb, text),
  public.claim_telegram_batch(int), public.finish_hackathon(uuid, jsonb),
  private.telegram_now(), private.is_quiet_hours(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_job(text, interval), public.enqueue_notifications(uuid[], text, jsonb, text),
  public.claim_telegram_batch(int) to service_role;
grant execute on function public.finish_hackathon(uuid, jsonb) to authenticated, service_role;
