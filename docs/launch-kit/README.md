# Launch kit

Operations material for the pilot launch; nothing here is deployed. The plan is `docs/04-launch-runbook.md`, this page adds the paper and the commands.

| When | Follow |
|---|---|
| T−3 days | docs/04 §7.3 |
| Rehearsal: timeline, testers, drills, devices, triage | docs/04 §9 |
| T−1 day, T−1 hour | docs/04 §7.4, §7.5 |
| Go / no-go | docs/04 §10 |
| After the event | docs/04 §7.6 |

## Paper

Open `print.html` in Chrome and print it: A4, one-sided, scale 100 %, no margins. `print.html?domain=<host>` puts another address on the cards. 17 pages:

| Pages | What |
|---|---|
| 1–3 | A6 cards to cut out: 6 coordinators, 2 buffet, 1 presenter |
| 4–8 | lane posters 1–5 |
| 9–13 | paper-mode sheets for lanes 1–5, 30 rows each: print them twice for 300 students |
| 14–15 | tester cards T1–T20 to cut out |
| 16–17 | rehearsal: measurement sheet, drill list |

The A4 `/go` poster with the QR code comes from the app: `/admin/campaigns/<slug>/screen?print=1`.

## Load tests

They need k6 (`brew install k6`; the npm package `k6` is a placeholder) and `psql`. A hosted run needs the owner's go every time. Each script takes the project from the env file:

| Target | Env file | Add to `seed-load.ts` and `cleanup-load.ts` |
|---|---|---|
| local | `.env.local` | nothing |
| staging | `.env.staging.local` | `--target=staging --confirm-ref=<staging ref>` |
| production, only `smoke` | `.env.prod.local` | `--target=prod --confirm-ref=<prod ref>` |

On a hosted project the scripts print the address and wait for `yes`. **`seed-load.ts` prints the `k6`, `psql` and cleanup lines with every value filled in (locally also a line for a machine without `psql`): copy those.** Below, `…` stands for what it fills in. The tokens live an hour, so start k6 within 50 minutes. `$DB_URL` is the project's connection string (Dashboard → Connect); keep it in the shell, not in a file.

### LT-1: every coupon exactly once (P0, three passes in a row on staging, each with a fresh seed)

```bash
pnpm exec tsx --env-file=.env.local scripts/launch/seed-load.ts redeem
k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/redeem.js
psql "$DB_URL" -v cid=… -v herd=… -v scanners=… -v coupons=300 -v scans=460 -v self=30 -f tests/load/assert.sql
pnpm exec tsx --env-file=.env.local scripts/launch/cleanup-load.ts
```

Passed: `redeemed` 300, `used_other` 130, `used_self` 30, `unexpected` 0, p95 under 800 ms, and 8 rows `t`. Should k6 refuse `iterationInTest`, add `-e PER_VU=1`.

### LT-3, LT-2, LT-4: one seed, in this order

Read the rate limits back first (below).

```bash
pnpm exec tsx --env-file=.env.local scripts/launch/seed-load.ts claim
# LT-3: 300 sign-ins in a minute. It writes the tokens for the next two
K6_CONSOLE_OUTPUT=tests/load/.out/claim-tokens.json K6_LOG_FORMAT=raw k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/auth-burst.js
# LT-2: 300 students, 250 coupons
k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/claim.js
psql "$DB_URL" -v cid=… -v coupons=250 -f tests/load/assert-claim.sql
# LT-4: three minutes of polling. First export ADMIN_EMAIL, ADMIN_PASSWORD, SITE_URL=https://<preview>
# and, for a protected preview, VERCEL_AUTOMATION_BYPASS_SECRET
k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/poll-soak.js
pnpm exec tsx --env-file=.env.local scripts/launch/cleanup-load.ts
```

Passed: LT-3 `signed_in` 300, `refused` 0, p95 under 2 s · LT-2 `answered` 320, `unexpected` 0, and 4 rows `t` · LT-4 `errors` 0, `rest_ms` p95 under 500 ms, `page_ms` p95 under 1,500 ms.

### Smoke: the same check inside a real campaign in test mode

The campaign is started and in test mode. On `/admin/campaigns/<slug>` first «Скачать статистику (JSON)», then «Сбросить тестовые данные», «Сколько купонов» at 30 or more and «Приём в буфете» around now. Production runs it once, on T−1 day after the rehearsal (P7).

```bash
pnpm exec tsx --env-file=.env.prod.local scripts/launch/seed-load.ts smoke --campaign=binom --target=prod --confirm-ref=<prod ref>
k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/redeem.js
psql "$DB_URL" -v cid=… -v herd=… -v scanners=… -v coupons=30 -v scans=50 -v self=0 -f tests/load/assert.sql
pnpm exec tsx --env-file=.env.prod.local scripts/launch/cleanup-load.ts --campaign=binom --target=prod --confirm-ref=<prod ref>
```

Passed: `redeemed` 30, `used_other` 20, `used_self` 0, `unexpected` 0, and 8 rows `t`. To try it locally: `--env-file=.env.local`, `--campaign=launch`, no other options, and `pnpm db:reset` afterwards.

### Rate limits

The event values are in docs/04 §3.4. Read them back, once per project:

```bash
set -a; source .env.staging.local; set +a; curl -s "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/config/auth" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" | jq 'with_entries(select(.key|startswith("rate_limit_")))'
```

### Afterwards

- Always run `cleanup-load.ts`, also after a failed run. It can be repeated; the next seed refuses to start while people of the last one are still there.
- `tests/load/.out/` holds access tokens and passwords. It is git-ignored, and the cleanup deletes it.
- Every run goes into `PROGRESS.md`: date, environment, the k6 summary, the SQL rows. The measurement sheet of the rehearsal goes there too.
