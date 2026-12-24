// scripts/rls-smoke.ts — node >= 20, run with tsx. Exit code 1 on the first failed expectation.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import assert from 'node:assert/strict'

const URL = process.env.SUPABASE_URL!
const PUB = process.env.SUPABASE_PUBLISHABLE_KEY!
const PW = process.env.SEED_PASSWORD!
const BINOM = '00000000-0000-4000-a000-000000000001'
const ARU = '10000000-0000-4000-a000-000000000005'
const admin = createClient(URL, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } })
const guest = createClient(URL, PUB, { auth: { persistSession: false } })

async function as(email: string): Promise<SupabaseClient> {
  const c = createClient(URL, PUB, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email, password: PW })
  if (error) throw new Error(`${email}: ${error.message}`)
  return c
}
const rows = async (q: PromiseLike<{ data: unknown[] | null; error: { code?: string } | null }>) => {
  const { data, error } = await q
  return error ? `error:${error.code}` : (data ?? []).length
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

async function main() {   // P1 platform fix: tsx compiles .ts to CJS here, which rejects top-level await
// 1. Role matrix (expected = row count, or 'error:42501' for missing privileges)
const dana = await as('dana@binom.test'), committee = await as('admissions@demo-university.test')
const teacher = await as('g.serikovna@binom.test'), pending = await as('new.teacher@binom.test')
const matrix: Array<[string, () => Promise<number | string>, number | string]> = [
  ['guest profiles', () => rows(guest.from('profiles').select('id')), 'error:42501'],
  ['guest PII', () => rows(guest.from('profile_private').select('user_id')), 'error:42501'],
  ['guest showcase', () => rows(guest.rpc('showcase_works')), 2],
  ['student other PII', () => rows(dana.from('profile_private').select('user_id').neq('user_id', '10000000-0000-4000-a000-000000000007')), 0],
  ['student sees aru card', () => rows(dana.from('profiles').select('id').eq('id', ARU)), 1],
  ['pending teacher sees students', () => rows(pending.from('profiles').select('id').eq('role', 'student')), 0],
  ['teacher reads aru PII', () => rows(teacher.from('profile_private').select('user_id').eq('user_id', ARU)), 1],
  ['committee students', () => rows(committee.from('profiles').select('id').eq('role', 'student')), 1],
  ['committee PII', () => rows(committee.from('profile_private').select('user_id').neq('user_id', '10000000-0000-4000-a000-000000000013')), 0],
]
for (const [name, run, expected] of matrix) assert.equal(await run(), expected, name)
assert.equal((await dana.from('profiles').update({ role: 'admin' }).eq('id', '10000000-0000-4000-a000-000000000007')).error?.code, '42501', 'no self-promotion')

// 2. Capacity race: 40 parallel one-click joins on a 10-seat initiative -> exactly 10 registered, 30 waitlisted
const start = new Date(Date.now() + 2 * 864e5)
const { data: ini, error: e1 } = await teacher.from('initiatives')
  .insert({ title: 'Race test', starts_at: start.toISOString(), ends_at: new Date(+start + 72e5).toISOString(), capacity: 10 })
  .select('id').single()
if (e1) throw e1
await teacher.rpc('set_initiative_status', { p_initiative_id: ini.id, p_status: 'published' })
const racers = await Promise.all(range(40).map(async (i) => {
  const email = `race${i}@binom.test`
  await admin.auth.admin.createUser({ email, password: PW, email_confirm: true, user_metadata: { first_name: 'Race', last_name: `N${i}` } })
  const c = await as(email)
  const { error } = await c.rpc('complete_onboarding', { p_role: 'student', p_first_name: 'Race', p_last_name: `N${i}`,
    p_school_id: BINOM, p_grade: 9, p_join_code: 'BINOM1', p_accept_terms: true })
  if (error) throw error
  return c
}))
const joins = await Promise.all(racers.map((c) => c.rpc('join_initiative', { p_initiative_id: ini.id })))
const st = joins.map((j) => j.data?.[0]?.status)
assert.equal(st.filter((s) => s === 'registered').length, 10, 'capacity is never exceeded')
assert.equal(st.filter((s) => s === 'waitlisted').length, 30, 'the rest is waitlisted')

// 3. Double tap: 10 parallel joins by one student -> one signup row
const taps = await Promise.all(range(10).map(() => racers[0]!.rpc('join_initiative', { p_initiative_id: ini.id })))
assert.equal(new Set(taps.map((t) => t.data?.[0]?.signup_id)).size, 1, 'join is idempotent under concurrency')

// 4. Coupon issuance race (same account) and redemption race (5 volunteers, 20 scans of one QR)
const issued = await Promise.all(range(10).map(() => racers[1]!.rpc('issue_launch_coupon', { p_campaign_slug: 'launch' })))
const tokens = new Set(issued.map((r) => r.data?.[0]?.token))
assert.equal(tokens.size, 1, 'one coupon per account under concurrency')
const vols = await Promise.all(['timur', 'vol2', 'vol3', 'vol4', 'vol5'].map((n) => as(`${n}@binom.test`)))
const scans = await Promise.all(range(20).map((i) => vols[i % 5]!.rpc('redeem_coupon', { p_token: [...tokens][0] })))
const res = scans.map((s) => s.data?.[0]?.result)
assert.equal(res.filter((r) => r === 'redeemed').length, 1, 'exactly one green screen (L4)')
assert.equal(res.filter((r) => r === 'already_used').length, 19, 'all other scans red (L5)')

// 5. P2 (Δ2 and the identity gaps): the same walls through the Data API
const DANA = '10000000-0000-4000-a000-000000000007', ERASYL = '10000000-0000-4000-a000-000000000008'
assert.equal((await guest.rpc('check_committee_invite', { p_invite_code: 'KOM-DEMO-0001' })).error?.code, '42501', 'guests cannot probe invite codes')
const erasyl = await as('erasyl@binom.test')
assert.equal((await erasyl.from('profiles').update({ grade: 8 }).eq('id', ERASYL)).error?.code, '42501', 'students cannot change their grade (R26)')
const joined = await erasyl.rpc('submit_school_join_code', { p_join_code: 'BINOM1' })
assert.equal(joined.error, null, 'the school code is accepted')
assert.equal(joined.data, true, 'the school code confirms membership')
assert.equal((await dana.rpc('set_student_grade', { p_user_id: ARU, p_grade: 10 })).error?.code, '42501', 'students cannot set grades')
assert.equal((await dana.rpc('record_guardian_consent', { p_user_id: DANA, p_granted: true })).error?.code, '42501', 'students cannot record consent (R28)')
console.log('rls-smoke: all checks passed')
}
main().catch((e) => { console.error(e); process.exit(1) })
