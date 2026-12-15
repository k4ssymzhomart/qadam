// scripts/seed-hosted.ts — reference data and the platform admin on a hosted project (P1 §5.7, docs/03 §5.11, §6.9).
//   pnpm exec tsx --env-file=.env.staging.local scripts/seed-hosted.ts --target=staging [--demo] [--yes]
//   pnpm exec tsx --env-file=.env.prod.local scripts/seed-hosted.ts --target=prod [--yes]      (never --demo)
// Idempotent: rows are inserted when absent and never overwritten, so a re-run keeps what was edited in the app later
// (partner logos and seals, is_active, order, the admin's name). The run must match its target: --target=staging
// checks the loaded environment against .env.staging.local (prod: .env.prod.local) and stops on a mismatch.
// Never prints a password: generated ones are appended to the git-ignored .secrets/<target>-passwords.txt.
// Never run supabase/seed.sql on a hosted project; this script is the only hosted seed.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomBytes } from 'node:crypto'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { parseEnv } from 'node:util'
import { brand } from '../src/config/brand'
import { PRIVACY_VERSION } from '../src/config/legal'
import type { Database } from '../src/lib/supabase/types'
import { checkSeedTarget } from './lib/seed-guard'

type Client = SupabaseClient<Database>

const args = new Map(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=')
    return [k ?? '', v ?? 'true'] as const
  }),
)
const target = args.get('target')
const demo = args.get('demo') === 'true'
const assumeYes = args.get('yes') === 'true'

const URL = process.env.SUPABASE_URL ?? ''
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY ?? ''
const SECRET = process.env.SUPABASE_SECRET_KEY ?? ''
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase()
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? ''

function fail(message: string): never {
  console.error(`seed-hosted: ${message}`)
  process.exit(1)
}

const password = () => randomBytes(15).toString('base64url') // 20 characters
const secretsFile = () => `.secrets/${target}-passwords.txt`
let appended = 0
function remember(label: string, email: string, pw: string) {
  appended++
  if (!existsSync('.secrets')) mkdirSync('.secrets', { mode: 0o700 })
  appendFileSync(secretsFile(), `${new Date().toISOString()}\t${label}\t${email}\t${pw}\n`, { mode: 0o600 })
  chmodSync(secretsFile(), 0o600)
}

const SCHOOL = {
  slug: 'binom',
  name_ru: 'Школа BINOM',
  name_kk: 'BINOM мектебі',
  name_en: 'BINOM School',
  city: 'Астана',
}
const PARTNERS = [
  {
    slug: 'binom',
    name_ru: 'Школа BINOM',
    name_kk: 'BINOM мектебі',
    name_en: 'BINOM School',
    kind: 'school',
    is_active: true,
    sort_order: 1,
  },
  {
    slug: 'bi-group',
    name_ru: 'BI Group',
    name_kk: 'BI Group',
    name_en: 'BI Group',
    kind: 'company',
    is_active: true,
    sort_order: 2,
  },
  {
    slug: 'fc-astana',
    name_ru: 'ФК «Астана»',
    name_kk: '«Астана» ФК',
    name_en: 'FC Astana',
    kind: 'sports_club',
    is_active: false,
    sort_order: 3,
  },
  {
    slug: 'barys-arena',
    name_ru: '«Барыс Арена»',
    name_kk: '«Барыс Арена»',
    name_en: 'Barys Arena',
    kind: 'venue',
    is_active: false,
    sort_order: 4,
  },
] as const

async function confirm() {
  console.log(`seed-hosted: target ${target} → ${URL}${demo ? ' (with --demo)' : ''}`)
  if (assumeYes) return
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = (await rl.question('Type "yes" to continue: ')).trim()
  rl.close()
  if (answer !== 'yes') fail('cancelled')
}

async function findUserId(admin: Client, email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) fail(`listUsers: ${error.message}`)
    const hit = data.users.find((u) => u.email?.toLowerCase() === email)
    if (hit) return hit.id
    if (data.users.length < 200) return null
  }
  return null
}

async function createConfirmedUser(admin: Client, email: string, first: string, last: string) {
  const pw = password()
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { first_name: first, last_name: last },
  })
  if (error || !data.user) fail(`createUser ${email}: ${error?.message}`)
  return { id: data.user.id, password: pw }
}

async function signIn(email: string, pw: string): Promise<Client> {
  const client = createClient<Database>(URL, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await client.auth.signInWithPassword({ email, password: pw })
  if (error) fail(`sign-in ${email}: ${error.message}`)
  return client
}

function readTargetFile(t: string | undefined) {
  const file = `.env.${t}.local`
  return (t === 'staging' || t === 'prod') && existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : null
}

async function main() {
  const problem = checkSeedTarget({ target, demo, env: process.env, targetFile: readTargetFile(target) })
  if (problem) fail(problem)
  if (!URL || !PUBLISHABLE || !SECRET)
    fail('SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY are required')
  if (!ADMIN_EMAIL) fail('ADMIN_EMAIL is required')
  await confirm()

  const admin = createClient<Database>(URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } })

  // 1. Reference data by natural key: insert when absent, never overwrite (ON CONFLICT DO NOTHING)
  const { error: schoolInsertError } = await admin
    .from('schools')
    .upsert(SCHOOL, { onConflict: 'slug', ignoreDuplicates: true })
  if (schoolInsertError) fail(`school: ${schoolInsertError.message}`)
  const { data: school, error: schoolError } = await admin.from('schools').select('id').eq('slug', SCHOOL.slug).single()
  if (schoolError || !school) fail(`school: ${schoolError?.message}`)
  const { error: partnerInsertError } = await admin.from('partners').upsert(
    PARTNERS.map((p) => ({ ...p, logo_path: null, seal_path: null })),
    { onConflict: 'slug', ignoreDuplicates: true },
  )
  if (partnerInsertError) fail(`partners: ${partnerInsertError.message}`)
  const { data: partners, error: partnerError } = await admin
    .from('partners')
    .select('id, slug')
    .in(
      'slug',
      PARTNERS.map((p) => p.slug),
    )
  if (partnerError || !partners) fail(`partners: ${partnerError?.message}`)
  const partnerId = (slug: string) => partners.find((p) => p.slug === slug)?.id
  const links = [
    { school_id: school.id, partner_id: partnerId('binom')!, on_certificates: true, sort_order: 1 },
    { school_id: school.id, partner_id: partnerId('bi-group')!, on_certificates: true, sort_order: 2 },
  ]
  const { error: linkError } = await admin
    .from('school_partners')
    .upsert(links, { onConflict: 'school_id,partner_id', ignoreDuplicates: true })
  if (linkError) fail(`school_partners: ${linkError.message}`)
  console.log('seed-hosted: school BINOM, 4 partners and 2 certificate partners are in place')

  // 2. The platform admin
  let adminId = await findUserId(admin, ADMIN_EMAIL)
  let adminPassword = ADMIN_PASSWORD
  let createdAdmin = false
  if (!adminId) {
    const created = await createConfirmedUser(admin, ADMIN_EMAIL, brand.name, 'Admin')
    adminId = created.id
    adminPassword = created.password
    createdAdmin = true
    remember('admin', ADMIN_EMAIL, created.password)
  }
  const { error: roleError } = await admin.from('profiles').update({ role: 'admin' }).eq('id', adminId)
  if (roleError) fail(`admin profile: ${roleError.message}`)
  // Name and onboarding time only while the profile is not onboarded: a re-run keeps what the admin set later.
  const { error: onboardError } = await admin
    .from('profiles')
    .update({ display_name: `${brand.name} Admin`, onboarded_at: new Date().toISOString() })
    .eq('id', adminId)
    .is('onboarded_at', null)
  if (onboardError) fail(`admin profile: ${onboardError.message}`)
  console.log(`seed-hosted: admin ${createdAdmin ? 'created' : 'already exists'} (${ADMIN_EMAIL})`)

  // 3. Steps that need an admin session (the RPCs check auth.uid())
  if (!adminPassword) {
    console.log('seed-hosted: no ADMIN_PASSWORD in the env file, so the join-code rotation and --demo are skipped')
    return finish()
  }
  const adminSession = await signIn(ADMIN_EMAIL, adminPassword)
  let joinCode: string | null = null
  if (createdAdmin) {
    const { data, error } = await adminSession.rpc('rotate_school_join_code', { p_school_id: school.id })
    if (error) fail(`rotate_school_join_code: ${error.message}`)
    joinCode = data
    console.log(`seed-hosted: BINOM join code ${joinCode} (shown once; rotate it in the app later)`)
  }

  if (demo) await seedDemo(admin, adminSession, school.id, joinCode)
  finish()
}

async function seedDemo(admin: Client, adminSession: Client, schoolId: string, joinCode: string | null) {
  // Synthetic @example.com accounts with random passwords (owner decision); existing ones are skipped.
  const onboard = async (email: string, first: string, last: string, extra: Record<string, unknown>) => {
    if (await findUserId(admin, email)) {
      console.log(`seed-hosted: demo ${email} exists, skipped`)
      return null
    }
    const user = await createConfirmedUser(admin, email, first, last)
    remember('demo', email, user.password)
    const session = await signIn(email, user.password)
    const { error } = await session.rpc('complete_onboarding', {
      p_first_name: first,
      p_last_name: last,
      p_accept_terms: true,
      p_privacy_version: PRIVACY_VERSION,
      p_locale: 'ru',
      ...extra,
    } as Database['public']['Functions']['complete_onboarding']['Args'])
    if (error) fail(`complete_onboarding ${email}: ${error.message}`)
    console.log(`seed-hosted: demo ${email} onboarded`)
    return user.id
  }

  const zavuch = await onboard('demo-zavuch@example.com', 'Айдос', 'Демо', {
    p_role: 'teacher',
    p_school_id: schoolId,
    p_staff_title: 'Завуч',
  })
  if (zavuch) {
    await rpcOrFail(adminSession, 'set_teacher_status', { p_user_id: zavuch, p_status: 'verified' })
    await rpcOrFail(adminSession, 'set_user_role', { p_user_id: zavuch, p_role: 'school_admin' })
  }
  const teacher = await onboard('demo-teacher@example.com', 'Гульнара', 'Демо', {
    p_role: 'teacher',
    p_school_id: schoolId,
  })
  if (teacher) await rpcOrFail(adminSession, 'set_teacher_status', { p_user_id: teacher, p_status: 'verified' })

  if (!joinCode) console.log('seed-hosted: no join code from this run, so new demo students stay unverified')
  for (const grade of [7, 9, 10]) {
    await onboard(`demo-student${grade}@example.com`, 'Ученик', `Демо${grade}`, {
      p_role: 'student',
      p_school_id: schoolId,
      p_grade: grade,
      ...(joinCode ? { p_join_code: joinCode } : {}),
    })
  }

  if (!(await findUserId(admin, 'demo-committee@example.com'))) {
    const { data: invite, error } = await adminSession.rpc('create_committee_invite', {
      p_institution_name: 'Demo University',
      p_max_uses: 1,
      p_valid_days: 30,
    })
    if (error || !invite) fail(`create_committee_invite: ${error?.message}`)
    await onboard('demo-committee@example.com', 'Динара', 'Демо', { p_role: 'committee', p_invite_code: invite })
  } else {
    console.log('seed-hosted: demo demo-committee@example.com exists, skipped')
  }
}

async function rpcOrFail(client: Client, fn: 'set_teacher_status' | 'set_user_role', params: Record<string, unknown>) {
  const { error } = await client.rpc(fn, params as never)
  if (error) fail(`${fn}: ${error.message}`)
}

function finish() {
  if (appended) console.log(`seed-hosted: ${appended} new password(s) appended to ${secretsFile()} (mode 600)`)
  console.log('seed-hosted: done')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
