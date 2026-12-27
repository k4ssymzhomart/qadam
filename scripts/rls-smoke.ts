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
const winner = res.indexOf('redeemed') % 5
const repeat = (n: number) => vols[n % 5]!.rpc('redeem_coupon', { p_token: [...tokens][0]! })
const [mine, theirs] = [(await repeat(winner)).data?.[0], (await repeat(winner + 1)).data?.[0]]
assert.deepEqual([mine?.result, mine?.redeemed_by_me], ['already_used', true], 'the coordinator who gave it is told so (Δ6)')
assert.deepEqual([theirs?.result, theirs?.redeemed_by_me], ['already_used', false], 'another coordinator is not')
await signUps()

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
// 6. P4 (Δ4): works, files, teams and materials through the real APIs. Storage has its own service, so pgTAP cannot see it.
await works([racers[2]!, racers[3]!], teacher)
await teams(racers.slice(2, 10))
// 7. P7 (Δ7 and the hardening)
await pilot(dana, teacher, committee)
console.log('rls-smoke: all checks passed')
}

const PDF = new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' })
const code = (r: { error: { code?: string; message?: string } | null }) => r.error?.message ?? r.error?.code ?? null

/** The bytes of a work are readable exactly when the work is; a schoolmate and a guest never see the original file name. */
export async function works([author, stranger]: SupabaseClient[], teacher: SupabaseClient) {
  const { data: work, error } = await author!.from('works')
    .insert({ type: 'research', title: 'Smoke: качество воды', body: 'а'.repeat(120), author_display: 'pseudonym', visibility: 'public' })
    .select('id').single()
  if (error) throw error
  const path = `${work.id}/${crypto.randomUUID()}.pdf`, files = (c: SupabaseClient) => c.storage.from('work-files')
  const sign = async (c: SupabaseClient) => (await files(c).createSignedUrl(path, 60)).data?.signedUrl ?? null
  assert.ok((await files(stranger!).upload(path, PDF)).error, 'nobody uploads into the work of somebody else')
  assert.ok((await files(guest).upload(path, PDF)).error, 'guests cannot upload')
  assert.equal((await files(author!).upload(path, PDF)).error, null, 'the author uploads into the own draft')
  assert.ok((await files(author!).upload(`${work.id}/${crypto.randomUUID()}.svg`, new Blob(['<svg/>'], { type: 'image/svg+xml' }))).error, 'other file types are refused (N4)')
  const row = { work_id: work.id, storage_path: path, file_name: 'Фамилия Имя.pdf', mime_type: 'application/pdf', size_bytes: PDF.size }
  assert.equal((await author!.from('work_files').insert(row)).error, null, 'the author registers the file')
  assert.equal((await author!.from('works').update({ public_author_label: 'Кто-то' }).eq('id', work.id)).error?.code, '42501', 'nobody writes the public signature by hand (R7)')
  for (const [who, c] of [['a schoolmate', stranger!], ['a guest', guest]] as const) assert.equal(await sign(c), null, `${who} gets no link to a draft`)
  assert.equal((await author!.rpc('submit_work', { p_work_id: work.id })).error, null, 'the work goes to review')
  assert.ok((await files(author!).upload(`${work.id}/${crypto.randomUUID()}.pdf`, PDF)).error, 'files are closed during the review')
  assert.equal(await sign(guest), null, 'a submitted work is not public yet')
  assert.equal((await teacher.rpc('review_work', { p_work_id: work.id, p_decision: 'reviewed', p_grade: 5 })).error, null, 'the teacher accepts it')
  for (const [who, c] of [['a schoolmate', stranger!], ['a guest', guest]] as const) assert.equal((await fetch((await sign(c)) ?? '')).status, 200, `${who} downloads a public work`)
  const seen = [(await stranger!.rpc('get_work', { p_work_id: work.id })).data, (await guest.rpc('showcase_work', { p_work_id: work.id })).data]
  for (const w of seen) {
    assert.equal(w?.files?.[0]?.position, 1, 'the file is listed by its number')
    assert.doesNotMatch(JSON.stringify(w), /Фамилия|"last_grade": ?5|"grade"/, 'no original file name and no mark leaves')
    assert.equal(w?.author_id ?? null, null, 'no author id behind a pseudonym (N5)')
  }
  assert.equal(await rows(guest.from('works').select('id')), 'error:42501', 'guests never read the table')
  assert.equal(await rows(stranger!.from('works').select('id').eq('id', work.id)), 0, 'schoolmates never read the table')
}

/** One free place and five acceptances at once, one team registered five times at once; what a team handed in stays closed. */
export async function teams([lead, ...others]: SupabaseClient[]) {
  const { data: team, error } = await lead!.from('teams').insert({ name: 'Smoke', is_recruiting: true, visibility: 'school' }).select('id').single()
  if (error) throw error
  const { data: role, error: e2 } = await lead!.from('team_roles').insert({ team_id: team.id, title: 'designer', slots: 1 }).select('id').single()
  if (e2) throw e2
  const applicants = others.slice(0, 5)
  const ids = await Promise.all(applicants.map(async (c) => (await c.rpc('apply_to_team', { p_team_id: team.id, p_team_role_id: role.id, p_message: 'Smoke' })).data))
  assert.ok(ids.every(Boolean), 'five students apply')
  assert.equal(code(await others[5]!.rpc('decide_application', { p_application_id: ids[0], p_accept: true })), 'forbidden', 'only a lead decides')
  assert.equal(await rows(others[5]!.from('team_applications').select('id').eq('team_id', team.id)), 0, 'applications are closed to others')
  const decided = await Promise.all(ids.map((id) => lead!.rpc('decide_application', { p_application_id: id, p_accept: true })))
  assert.deepEqual(decided.map(code).sort(), [null, ...Array(4).fill('role_full')].sort(), 'one place, one new member')
  assert.equal(await rows(lead!.from('team_members').select('user_id').eq('team_id', team.id)), 2, 'the team has two members')

  const { data: hackathon, error: e3 } = await (await as('g.serikovna@binom.test')).from('hackathons')
    .insert({ title: 'Smoke', starts_at: new Date(Date.now() + 864e5).toISOString(), ends_at: new Date(Date.now() + 2 * 864e5).toISOString(), min_team_size: 1, max_team_size: 5 })
    .select('id').single()
  if (e3) throw e3
  const register = () => lead!.rpc('register_hackathon_team', { p_hackathon_id: hackathon.id, p_team_id: team.id })
  assert.equal(code(await register()), 'registration_closed', 'nobody registers before the registration opens')
  await (await as('g.serikovna@binom.test')).rpc('set_hackathon_status', { p_hackathon_id: hackathon.id, p_status: 'registration_open' })
  const taps = await Promise.all(range(5).map(register))
  assert.equal(new Set(taps.map((t) => t.data)).size, 1, 'a team registers once under concurrency')
  // The time alone would do: next to the list of reviewed works it says which team is behind a pseudonym.
  for (const column of ['submission_work_id', 'submitted_at'])
    assert.equal(await rows(others[5]!.from('hackathon_teams').select(`team_id, ${column}`).eq('hackathon_id', hackathon.id)), 'error:42501', `what a team handed in and when is not in the table grant (N5): ${column}`)
  assert.equal(await rows(others[5]!.rpc('hackathon_submissions', { p_hackathon_id: hackathon.id })), 0, 'other students see no submissions')
}

/** Ten people come back from the sign-in page at the same moment: each of them is registered and has the coupon at once (P6 G2). */
export async function signUps() {
  const people = await Promise.all(range(10).map(async (i) => {
    const email = `signup${i}-${Date.now()}@binom.test`
    const { error } = await admin.auth.admin.createUser({ email, password: PW, email_confirm: true, user_metadata: { first_name: 'Launch', last_name: `N${i}` } })
    if (error) throw error
    return as(email)
  }))
  const answers = await Promise.all(people.map((c, i) => c.rpc('complete_onboarding', { p_role: 'student', p_first_name: 'Launch',
    p_last_name: `N${i}`, p_school_id: BINOM, p_grade: 9, p_accept_terms: true, p_campaign_slug: 'launch' })))
  assert.deepEqual(answers.map((a) => a.error?.message ?? null), range(10).map(() => null), 'ten sign-ups at once all succeed')
  assert.deepEqual(await Promise.all(people.map((c) => rows(c.from('coupons').select('id')))), range(10).map(() => 1),
    'everybody who signs up at the same moment has the coupon right away (L2)')
}

/** What only the app's server may do, the columns nobody reads any more, and who opens the file of a certificate. */
export async function pilot(student: SupabaseClient, teacher: SupabaseClient, committee: SupabaseClient) {
  const waiting = async () => (await admin.from('notifications').select('id', { count: 'exact', head: true }).eq('telegram_status', 'pending')).count
  const before = await waiting()
  assert.equal((await student.rpc('claim_telegram_batch', { p_limit: 5 })).error?.code, '42501', 'only the server claims Telegram messages')
  assert.equal(await waiting(), before, 'a refused claim takes nothing out of the queue')
  assert.equal(await rows(teacher.from('profile_private').select('email').eq('user_id', ARU)), 'error:42501', 'staff read no email of a student')
  const aru = await as('aru@binom.test')
  assert.equal((await aru.rpc('finish_hackathon', { p_hackathon_id: '40000000-0000-4000-a000-000000000001', p_places: {} })).error?.code, '42501', 'students do not finish a hackathon')
  const { data: own, error } = await aru.from('certificates').select('code').eq('recipient_id', ARU).limit(1).single()
  if (error) throw error
  const path = `${ARU}/${own.code}/ru.pdf`, files = (c: SupabaseClient) => c.storage.from('certificates')
  assert.equal((await files(admin).upload(path, PDF, { upsert: true })).error, null, 'the server stores the file')
  assert.ok((await files(committee).download(path)).error, 'a committee member opens no file of a certificate')
  assert.ok((await files(student).download(path)).error, 'nor does another student')
  assert.equal((await files(aru).download(path)).error, null, 'the holder does')
  assert.equal((await files(teacher).download(path)).error, null, 'and the staff of the school')
  assert.ok((await files(aru).upload(path, PDF, { upsert: true })).error, 'nobody but the server writes there')
  assert.equal((await files(admin).remove([path])).error, null)
}
main().catch((e) => { console.error(e); process.exit(1) })
