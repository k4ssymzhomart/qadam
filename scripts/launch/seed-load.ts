// scripts/launch/seed-load.ts — synthetic people, coupons and tokens for the load tests (P6 §5.10, docs/04 §8).
//   pnpm exec tsx --env-file=.env.local scripts/launch/seed-load.ts <redeem|claim>
//   pnpm exec tsx --env-file=.env.local scripts/launch/seed-load.ts smoke --campaign=launch
//   … --env-file=.env.staging.local … redeem --target=staging --confirm-ref=<project ref>
//   … --env-file=.env.prod.local … smoke --campaign=binom --target=prod --confirm-ref=<project ref>   (smoke only)
// It prints the k6 and psql commands of this seed. Afterwards always cleanup-load.ts.
import { randomBytes } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { PRIVACY_VERSION } from '../../src/config/legal'
import {
  clientWith,
  confirm,
  done,
  env,
  fail,
  hundreds,
  inTens,
  loadPeople,
  openRun,
  OUT,
  recount,
  say,
} from './load-db'
import { checkSmokeCampaign, SMOKE_COUPONS, type LoadRun } from './load-guards'
import { newCoupon, planScans, SCANNERS, SHAPES, type LoadExpect } from './load-plan'

const HOLDERS = { redeem: 300, claim: 0, smoke: SMOKE_COUPONS }
const STOCK = { redeem: 1000, claim: 250 }
const CLAIMERS = 300

/** What k6 and psql have to know about the seed (tests/load/.out/meta.json). */
type Meta = {
  mode: string
  url: string
  campaign: { id: string; slug: string }
  herd: string[]
  scanners: string[]
  expect: LoadExpect | { coupons: number }
}

const { run, admin } = openRun('seed-load')
const publishable = env('SUPABASE_PUBLISHABLE_KEY')
const mode = run.mode as Exclude<LoadRun['mode'], 'cleanup'> // checkRun gives the cleanup only to cleanup-load
const password = randomBytes(15).toString('base64url')
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()

/** Confirmed, onboarded students of the school. Not through the campaign: that would give each of them a coupon. */
async function createStudents(emails: string[], schoolId: string): Promise<string[]> {
  const ids = await inTens(emails, async (email) => {
    const number = email.match(/\d+/)![0]
    const user_metadata = { first_name: 'Тест', last_name: `Нагрузка ${number}` }
    const answer = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata })
    if (answer.error?.code === 'email_address_invalid')
      throw new Error('Auth refuses @example.com. Record it in PROGRESS.md and ask the owner (docs/04 §8.1)')
    return done(email, answer).data.user.id
  })
  const now = new Date().toISOString()
  for (const some of hundreds(ids)) {
    const profile = {
      school_id: schoolId,
      school_verified_at: now,
      school_verified_via: 'staff',
      grade: 9,
      onboarded_at: now,
    }
    const profiles = done('profiles', await admin.from('profiles').update(profile, { count: 'exact' }).in('id', some))
    const terms = { terms_accepted_at: now, privacy_version: PRIVACY_VERSION }
    const privates = done(
      'private profiles',
      await admin.from('profile_private').update(terms, { count: 'exact' }).in('user_id', some),
    )
    if (profiles.count !== some.length || privates.count !== some.length) throw new Error('an account has no profile')
  }
  return ids
}

async function smokeCampaign(slug: string) {
  const { data: campaign } = done(
    'campaign',
    await admin
      .from('campaigns')
      .select('id, slug, school_id, status, mode, redeem_starts_at, redeem_ends_at, max_coupons')
      .eq('slug', slug)
      .maybeSingle(),
  )
  const count = async (table: 'coupons' | 'coupon_scans') =>
    campaign
      ? (done(
          table,
          await admin.from(table).select('id', { count: 'exact', head: true }).eq('campaign_id', campaign.id),
        ).count ?? 0)
      : 0
  const problem = checkSmokeCampaign(
    campaign,
    { coupons: await count('coupons'), scans: await count('coupon_scans') },
    new Date(),
  )
  if (!campaign || problem) fail(problem ?? 'campaign not found')
  return campaign
}

async function newCampaign(kind: keyof typeof STOCK) {
  const { data: school } = done('school', await admin.from('schools').select('id').eq('slug', 'binom').single())
  const slug = `load-${Date.now().toString(36)}`
  const window = { starts: inHours(-1), ends: inHours(2) }
  const { data } = done(
    'campaign',
    await admin
      .from('campaigns')
      .insert({
        slug,
        school_id: school.id,
        title: `Нагрузочный тест ${slug}`,
        prize_label: { ru: 'Тест', kk: 'Тест', en: 'Test' },
        status: 'live',
        mode: 'test',
        registration_starts_at: window.starts,
        registration_ends_at: window.ends,
        redeem_starts_at: window.starts,
        redeem_ends_at: window.ends,
        max_coupons: STOCK[kind],
      })
      .select('id, slug, school_id')
      .single(),
  )
  return data
}

async function main() {
  if ((await loadPeople(admin)).length) fail('load people of an earlier run are still there: run cleanup-load.ts first')
  const existing = mode === 'smoke' ? await smokeCampaign(run.campaign!) : null
  const where = existing ? `campaign ${existing.slug}` : 'a campaign of its own'
  await confirm(run, `seeds ${mode} into ${where}`)

  try {
    await seed(existing)
  } catch (e) {
    const both = existing ? `cleanup-load.ts --campaign=${existing.slug}, then cleanup-load.ts` : 'cleanup-load.ts'
    fail(`${e instanceof Error ? e.message : e}\nPart of the seed is there. Remove it: ${both}`)
  }
}

async function seed(existing: { id: string; slug: string; school_id: string } | null) {
  const campaign = existing ?? (await newCampaign(mode as keyof typeof STOCK))
  const numbered = (kind: string, count: number, digits: number) =>
    Array.from({ length: count }, (_, i) => `load-${kind}-${String(i + 1).padStart(digits, '0')}@example.com`)
  const coordinators = numbered('coord', SCANNERS, 1)
  const claimers = mode === 'claim' ? numbered('claim', CLAIMERS, 3) : []
  const ids = await createStudents(
    [...coordinators, ...numbered('holder', HOLDERS[mode], 3), ...claimers],
    campaign.school_id,
  )
  const scannerIds = ids.slice(0, SCANNERS)
  const holderIds = ids.slice(SCANNERS, SCANNERS + HOLDERS[mode])

  done(
    'grants',
    await admin.from('coordinator_grants').insert(
      scannerIds.map((user_id) => ({
        user_id,
        scope: 'campaign' as const,
        campaign_id: campaign.id,
        expires_at: inHours(2),
        note: 'Нагрузочный тест',
      })),
    ),
  )
  const coupons = holderIds.map(newCoupon)
  if (coupons.length) {
    done(
      'coupons',
      await admin.from('coupons').insert(
        coupons.map(({ token, shortCode }, i) => ({
          campaign_id: campaign.id,
          user_id: holderIds[i]!,
          token,
          short_code: shortCode,
          is_test: true,
        })),
      ),
    )
    await recount(admin, campaign.id)
  }

  const scanners: { id: string; jwt: string }[] = []
  for (const [i, email] of coordinators.entries()) {
    const { data } = done(email, await clientWith(run, publishable).auth.signInWithPassword({ email, password }))
    scanners.push({ id: scannerIds[i]!, jwt: data.session.access_token })
  }

  const scans = mode === 'claim' ? null : planScans(coupons, SHAPES[mode])
  const meta: Meta = {
    mode,
    url: run.url,
    campaign: { id: campaign.id, slug: campaign.slug },
    herd: scans?.herd ?? [],
    scanners: scannerIds,
    expect: scans?.expect ?? { coupons: STOCK.claim },
  }
  rmSync(OUT, { recursive: true, force: true }) // tokens of an earlier seed would mix with these
  mkdirSync(OUT, { recursive: true, mode: 0o700 })
  const write = (name: string, value: unknown) =>
    writeFileSync(`${OUT}/${name}.json`, JSON.stringify(value), { mode: 0o600 })
  write('items', scans?.items ?? claimers.map((email) => ({ email, password })))
  write('scanners', scanners)
  write('meta', meta)
  say(`campaign ${campaign.slug} has ${ids.length} people and ${coupons.length} coupons, files in ${OUT}`)
  printCommands(meta)
}

/** The exact lines for this seed. The tokens live an hour, so k6 has to run within the next 50 minutes. */
function printCommands({ campaign, herd, scanners, expect }: Meta) {
  const k6 = (file: string, before = '') =>
    `${before}k6 run -e SUPABASE_URL=${run.url} -e SUPABASE_PUBLISHABLE_KEY=${publishable} tests/load/${file}`
  const psql = (file: string, values: Record<string, string | number>) => {
    const variables = Object.entries({ cid: campaign.id, ...values })
      .map(([name, value]) => `-v ${name}='${value}'`)
      .join(' ')
    if (run.target !== 'local') return `psql "$DB_URL" ${variables} -f tests/load/${file}`
    return [
      `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres ${variables} -f tests/load/${file}`,
      '# or, on a machine without psql:',
      `docker exec -i supabase_db_qadam psql -U postgres ${variables} < tests/load/${file}`,
    ].join('\n')
  }
  const lines =
    'coupons' in expect
      ? [
          '# LT-3, it writes the tokens for LT-2 and LT-4',
          k6('auth-burst.js', `K6_CONSOLE_OUTPUT=${OUT}/claim-tokens.json K6_LOG_FORMAT=raw `),
          '# LT-2, then 4 rows, each t',
          k6('claim.js'),
          psql('assert-claim.sql', { coupons: expect.coupons }),
          '# LT-4, with ADMIN_EMAIL, ADMIN_PASSWORD and SITE_URL in the environment',
          k6('poll-soak.js'),
        ]
      : [
          k6('redeem.js'),
          '# then 8 rows, each t',
          psql('assert.sql', {
            herd: `{${herd.join(',')}}`,
            scanners: `{${scanners.join(',')}}`,
            coupons: expect.redeemed,
            scans: expect.scan_rows,
            self: expect.used_self,
          }),
        ]
  const envFile = run.target === 'local' ? '.env.local' : `.env.${run.target}.local`
  const options = process.argv.slice(2).filter((word) => word.startsWith('--'))
  const cleanup = ['pnpm exec tsx', `--env-file=${envFile}`, 'scripts/launch/cleanup-load.ts', ...options].join(' ')
  console.log(['', '# Within 50 minutes:', ...lines, '# Afterwards, always:', cleanup, ''].join('\n'))
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)))
