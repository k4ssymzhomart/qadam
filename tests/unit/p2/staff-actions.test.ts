import { beforeEach, describe, expect, it, vi } from 'vitest'

// The Server Actions of the school hub, the admin pages and the profile (P2 §5.5): who may call them, what reaches the
// database, and what comes back. The RPCs check every rule again (pgTAP covers them).
type Failure = { code: string; message: string }
type Answer = { data?: unknown; error: Failure | null }
const ok: Answer = { data: null, error: null }
const me = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'
const school = '33333333-3333-4333-8333-333333333333'
const foreign = '44444444-4444-4444-8444-444444444444'

const guest = { id: me, schoolId: school, isStaff: false, isSchoolAdmin: false, isAdmin: false }
const teacher = { ...guest, isStaff: true }
const zavuch = { ...teacher, isSchoolAdmin: true }
const admin = { ...guest, schoolId: null, isAdmin: true }
let viewer = zavuch as Omit<typeof zavuch, 'schoolId'> & { schoolId: string | null }

const rpc = vi.fn<(name: string, args?: unknown) => Promise<Answer>>()
const writes: { table: string; op: string; values: unknown; id?: unknown }[] = []
let before: unknown = null
let written: Answer = { data: { id: school }, error: null }
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const refresh = vi.fn()
const signOut = vi.fn()
const findStudents = vi.fn(async (...args: unknown[]) => ({ rows: args, more: false }))
const updateUserById = vi.fn<(id: string, v: unknown) => Promise<{ error: { code: string } | null }>>()
const audit = vi.fn(async () => ({ error: null }))

const table = (name: string) => {
  const write = (op: string) => (values: unknown) => {
    const entry: (typeof writes)[number] = { table: name, op, values }
    writes.push(entry)
    const result = {
      eq: (_: string, id: unknown) => {
        entry.id = id
        return result
      },
      select: () => ({ maybeSingle: async () => written }),
      then: (resolve: (v: Answer) => unknown) => resolve(written),
    }
    return result
  }
  return {
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: before, error: null }) }) }),
    update: write('update'),
    insert: write('insert'),
  }
}

vi.mock('next/headers', () => ({ cookies: async () => ({ set: () => {} }) }))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer, requireUserId: async () => me }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc, from: table, auth: { signOut } }) }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ auth: { admin: { updateUserById } }, from: () => ({ insert: audit }) }),
}))
vi.mock('@/features/admin/queries', () => ({ findStudents, getStudentDetails: async () => null }))

const a = await import('@/features/admin/actions')
const p = await import('@/features/profile/actions')
const y = await import('@/features/privacy/actions')

const FORBIDDEN = { ok: false, error: { key: 'errors.forbidden', field: undefined } }
const DONE = { ok: true, data: undefined }
const invalid = (field: string) => ({ ok: false, error: { key: 'errors.invalid_input', field } })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  rpc.mockResolvedValue(ok)
  updateUserById.mockResolvedValue({ error: null })
  viewer = zavuch
  writes.length = 0
  before = null
  written = { data: { id: school }, error: null }
})

describe('who may decide (ROLE1–ROLE5)', () => {
  const byManagers = {
    setTeacherStatus: () => a.setTeacherStatus({ userId: other, status: 'verified' }),
    searchStudents: () => a.searchStudents({ query: '', offset: 0 }),
    openStudent: () => a.openStudent({ userId: other }),
    recordGuardianConsent: () => a.recordGuardianConsent({ userId: other, granted: false }),
    rotateJoinCode: () => a.rotateJoinCode({}),
  }
  const byAdmin = {
    setUserRole: () => a.setUserRole({ userId: other, role: 'school_admin' }),
    approveDeputy: () => a.approveDeputy({ userId: other }),
    createCommitteeInvite: () => a.createCommitteeInvite({ institution: 'NU', maxUses: '1', validDays: '30' }),
    revokeCommitteeInvite: () => a.revokeCommitteeInvite({ inviteId: other }),
    revokeCommitteeMember: () => a.revokeCommitteeMember({ userId: other }),
    confirmUserEmail: () => a.confirmUserEmail({ userId: other }),
  }
  const byStaff = {
    verifyStudent: () => a.verifyStudent({ userId: other, verified: true }),
    setStudentGrade: () => a.setStudentGrade({ userId: other, grade: 9 }),
    revokeCoordinator: () => a.revokeCoordinator({ grantId: other }),
  }
  const refused = async (who: typeof viewer, actions: Record<string, () => Promise<unknown>>) => {
    viewer = who
    for (const [name, call] of Object.entries(actions)) expect(await call(), name).toEqual(FORBIDDEN)
    expect(rpc).not.toHaveBeenCalled()
    expect(updateUserById).not.toHaveBeenCalled()
    expect(findStudents).not.toHaveBeenCalled()
  }
  it('refuses a student everything', () => refused(guest, { ...byManagers, ...byAdmin, ...byStaff }))
  it('refuses a teacher what belongs to the school_admin', () => refused(teacher, { ...byManagers, ...byAdmin }))
  it('refuses a school_admin what belongs to the admin', () => refused(zavuch, byAdmin))
  it('lets every confirmed teacher confirm a student', async () => {
    viewer = teacher
    for (const call of Object.values(byStaff)) expect(await call()).toEqual(DONE)
  })
})

describe('teachers [ROLE3]', () => {
  it('confirms, tells the teacher and records how long they waited', async () => {
    before = {
      school_id: school,
      teacher_status: 'pending',
      teacher_status_changed_at: null,
      created_at: new Date(Date.now() - 5 * 3_600_000).toISOString(),
    }
    expect(await a.setTeacherStatus({ userId: other, status: 'verified', reason: 'ignored' })).toEqual(DONE)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('set_teacher_status', { p_user_id: other, p_status: 'verified' })
    expect(track).toHaveBeenCalledExactlyOnceWith(
      'teacher_verified',
      { decision: 'approved', wait_hours_bucket: '4-23' },
      { userId: other, role: 'teacher', schoolId: school },
    )
    expect(flushTelegram).toHaveBeenCalled()
    expect(refresh).toHaveBeenCalled()
  })
  it('needs a reason to refuse or to take access back', async () => {
    for (const status of ['rejected', 'revoked'])
      expect(await a.setTeacherStatus({ userId: other, status, reason: '  no ' })).toEqual(invalid('reason'))
    expect(rpc).not.toHaveBeenCalled()
    before = { teacher_status: 'verified', created_at: '2026-12-01T00:00:00Z' }
    await a.setTeacherStatus({ userId: other, status: 'revoked', reason: ' Ушёл  из школы ' })
    expect(rpc).toHaveBeenCalledWith('set_teacher_status', {
      p_user_id: other,
      p_status: 'revoked',
      p_reason: 'Ушёл из школы',
    })
    expect(track).not.toHaveBeenCalled() // only the first answer to a request is counted
  })
  it('confirms a waiting teacher before the promotion, and stops when that fails', async () => {
    viewer = admin
    before = { teacher_status: 'pending', created_at: '2026-12-01T00:00:00Z' }
    await a.approveDeputy({ userId: other })
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['set_teacher_status', 'set_user_role'])
    rpc.mockClear()
    rpc.mockResolvedValueOnce({ error: { code: '42501', message: 'forbidden' } })
    expect(await a.approveDeputy({ userId: other })).toMatchObject({ ok: false })
    expect(rpc).toHaveBeenCalledOnce()
  })
})

describe('students [N5, N9]', () => {
  it('counts the first confirmation only, and «Не наш ученик» sends nothing', async () => {
    before = { school_id: school, grade: 9, school_verified_at: null }
    await a.verifyStudent({ userId: other, verified: true })
    expect(track).toHaveBeenCalledExactlyOnceWith(
      'school_verified',
      { method: 'staff' },
      { userId: other, role: 'student', schoolId: school, grade: 9 },
    )
    flushTelegram.mockClear()
    await a.verifyStudent({ userId: other, verified: false })
    expect(rpc).toHaveBeenLastCalledWith('verify_student_membership', { p_user_id: other, p_verified: false })
    expect(track).toHaveBeenCalledOnce()
    expect(flushTelegram).not.toHaveBeenCalled()
  })
  it('sends the parent’s details only with a consent', async () => {
    await a.recordGuardianConsent({
      userId: other,
      granted: true,
      method: 'school_form',
      guardianName: ' Сейткали  А. ',
      guardianContact: '',
    })
    expect(rpc).toHaveBeenLastCalledWith('record_guardian_consent', {
      p_user_id: other,
      p_granted: true,
      p_method: 'school_form',
      p_guardian_name: 'Сейткали А.',
      p_guardian_contact: undefined,
    })
    await a.recordGuardianConsent({ userId: other, granted: false, guardianName: 'x' })
    expect(rpc).toHaveBeenLastCalledWith('record_guardian_consent', { p_user_id: other, p_granted: false })
    expect(await a.recordGuardianConsent({ userId: other, granted: true, method: 'parent_online' })).toEqual(
      invalid('method'), // parents record that one themselves, later
    )
  })
  it('works in the school_admin’s own school whatever the browser sends', async () => {
    await a.searchStudents({ schoolId: foreign, query: ' Аружан ', offset: 0 })
    expect(findStudents).toHaveBeenCalledWith(school, 'Аружан', 0)
    rpc.mockResolvedValueOnce({ data: 'QWE234', error: null })
    expect(await a.rotateJoinCode({ schoolId: foreign })).toEqual({ ok: true, data: { code: 'QWE234' } })
    expect(rpc).toHaveBeenCalledWith('rotate_school_join_code', { p_school_id: school })
    viewer = admin
    await a.rotateJoinCode({ schoolId: foreign })
    expect(rpc).toHaveBeenLastCalledWith('rotate_school_join_code', { p_school_id: foreign })
    expect(await a.rotateJoinCode({})).toMatchObject({ error: { key: 'errors.school_required' } })
  })
  it('keeps grades between 5 and 11', async () => {
    expect(await a.setStudentGrade({ userId: other, grade: 12 })).toEqual(invalid('grade'))
  })
})

describe('coordinators [ROLE5]', () => {
  const day = 86_400_000
  const almaty = (ms: number) => new Date(Date.now() + ms + 5 * 3_600_000).toISOString().slice(0, 16)
  it('reads the end as Almaty time and takes the school from the caller', async () => {
    const until = almaty(30 * day)
    await a.grantCoordinator({ userId: other, scope: 'school', schoolId: foreign, until, note: ' ' })
    expect(rpc).toHaveBeenCalledWith('grant_coordinator', {
      p_user_id: other,
      p_scope: 'school',
      p_scope_id: school,
      p_expires_at: new Date(`${until}:00+05:00`).toISOString(),
      p_note: undefined,
    })
  })
  it('refuses an end in the past, too far ahead, or not a date', async () => {
    for (const until of [almaty(-day), almaty(400 * day), '2026-02-31T10:00', ''])
      expect(await a.grantCoordinator({ userId: other, scope: 'school', until })).toEqual({
        ok: false,
        error: { key: 'teacher.school.untilInvalid', field: 'until' },
      })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('needs an action or a campaign for the narrow scopes', async () => {
    expect(await a.grantCoordinator({ userId: other, scope: 'campaign', until: almaty(day) })).toEqual(
      invalid('targetId'),
    )
  })
  it('passes on what the database says', async () => {
    rpc.mockResolvedValueOnce({ error: { code: 'P0001', message: 'secret detail' } })
    expect(await a.revokeCoordinator({ grantId: other })).toEqual({ ok: false, error: { key: 'errors.generic' } })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret detail')
  })
})

describe('admin [ROLE4, CAP-A1, CAP-A7]', () => {
  const input = {
    slug: 'lyceum-5',
    nameRu: ' Лицей №5 ',
    nameKk: '',
    nameEn: '',
    city: 'Алматы',
    emailDomains: '@Lyceum5.kz, lyceum5.kz',
    requireGuardianConsent: true,
    isActive: true,
  }
  beforeEach(() => {
    viewer = admin
  })
  it('creates a one-use code with the numbers typed into the form', async () => {
    rpc.mockResolvedValueOnce({ data: 'KOM-AAAA-BBBB', error: null })
    expect(await a.createCommitteeInvite({ institution: ' NU ', maxUses: '3', validDays: '14' })).toEqual({
      ok: true,
      data: { code: 'KOM-AAAA-BBBB' },
    })
    expect(rpc).toHaveBeenCalledWith('create_committee_invite', {
      p_institution_name: 'NU',
      p_max_uses: 3,
      p_valid_days: 14,
    })
    for (const [field, value] of [
      ['institution', ' '],
      ['maxUses', '0'],
      ['maxUses', ''],
      ['validDays', '366'],
      ['validDays', '1.5'],
    ] as const)
      expect(
        await a.createCommitteeInvite({ institution: 'NU', maxUses: '1', validDays: '30', [field]: value }),
      ).toEqual(invalid(field))
  })
  it('adds a school, and changes one by its id', async () => {
    const row = {
      slug: 'lyceum-5',
      name_ru: 'Лицей №5',
      name_kk: null,
      name_en: null,
      city: 'Алматы',
      email_domains: ['lyceum5.kz'],
      require_guardian_consent: true,
      is_active: true,
    }
    expect(await a.upsertSchool(input)).toEqual(DONE)
    expect(await a.upsertSchool({ ...input, id: school })).toEqual(DONE)
    expect(writes).toEqual([
      { table: 'schools', op: 'insert', values: row },
      { table: 'schools', op: 'update', values: row, id: school },
    ])
  })
  it('names the field that is wrong', async () => {
    expect(await a.upsertSchool({ ...input, emailDomains: 'lyceum5.kz, gmail.com' })).toEqual({
      ok: false,
      error: { key: 'admin.schools.publicDomain', field: 'emailDomains' },
    })
    expect(await a.upsertSchool({ ...input, emailDomains: 'not a domain' })).toEqual(invalid('emailDomains'))
    expect(await a.upsertSchool({ ...input, slug: 'Лицей' })).toEqual(invalid('slug'))
    expect(writes).toEqual([])
    written = { error: { code: '23505', message: 'duplicate key' } }
    expect(await a.upsertSchool(input)).toEqual({ ok: false, error: { key: 'admin.schools.slugTaken', field: 'slug' } })
  })
  it('says so when no row was allowed to change', async () => {
    written = { data: null, error: null }
    expect(await a.upsertSchool({ ...input, id: school })).toEqual(FORBIDDEN)
    viewer = zavuch
    writes.length = 0
    expect(await a.upsertSchool(input)).toEqual(FORBIDDEN)
    expect(writes).toEqual([])
  })
  it('confirms an address with the secret key and leaves an audit row', async () => {
    expect(await a.confirmUserEmail({ userId: other })).toEqual(DONE)
    expect(updateUserById).toHaveBeenCalledWith(other, { email_confirm: true })
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ actor_id: me, action: 'admin.email_confirm', target_id: other }),
    )
    updateUserById.mockResolvedValueOnce({ error: { code: 'user_not_found' } })
    expect(await a.confirmUserEmail({ userId: other })).toMatchObject({ error: { key: 'errors.generic' } })
    expect(audit).toHaveBeenCalledOnce()
  })
})

describe('my profile (CAP-S2)', () => {
  it('writes tidy values to the caller’s own rows', async () => {
    await p.updateAvatarPreset({ preset: 'rocket' })
    await p.updateAvatarPreset({ preset: null })
    await p.updateSkills({ skills: [' Python ', 'python', 'Дизайн'] })
    await p.updateLegalName({ firstName: ' Аружан ', lastName: 'Сейткали', patronymic: ' ' })
    await p.updateTeacherCard({ displayName: 'Гүлнара апай', staffTitle: '', subjects: ['math'] })
    expect(writes).toEqual([
      { table: 'profiles', op: 'update', id: me, values: { avatar_preset: 'rocket' } },
      { table: 'profiles', op: 'update', id: me, values: { avatar_preset: null } },
      { table: 'profiles', op: 'update', id: me, values: { skills: ['python', 'дизайн'] } },
      {
        table: 'profile_private',
        op: 'update',
        id: me,
        values: { first_name: 'Аружан', last_name: 'Сейткали', patronymic: null },
      },
      {
        table: 'profiles',
        op: 'update',
        id: me,
        values: { display_name: 'Гүлнара апай', staff_title: null, subjects: ['math'] },
      },
    ])
  })
  it('refuses a picture that is not in the set, an empty name and too many skills', async () => {
    expect(await p.updateAvatarPreset({ preset: 'https://evil.test/a.png' })).toEqual(invalid('preset'))
    expect(await p.updateLegalName({ firstName: ' ', lastName: 'С', patronymic: '' })).toEqual(invalid('firstName'))
    expect(await p.updateSkills({ skills: Array.from({ length: 16 }, (_, i) => `skill ${i}`) })).toEqual(
      invalid('skills'),
    )
    expect(writes).toEqual([])
  })
})

describe('my data [N6, N9]', () => {
  it('returns the export as text for the browser to save', async () => {
    rpc.mockResolvedValueOnce({ data: { profile: { id: me } }, error: null })
    const res = await y.exportMyData()
    expect(res.ok && JSON.parse(res.data.json)).toEqual({ profile: { id: me }, files_signed: [] })
    rpc.mockResolvedValueOnce({ error: { code: 'PT429', message: 'rate_limited' } })
    expect(await y.exportMyData()).toEqual({ ok: false, error: { key: 'errors.rate_limited' } })
  })
  it('signs this device out only after the request was stored', async () => {
    rpc.mockResolvedValueOnce({ error: { code: 'XX000', message: 'boom' } })
    expect(await y.requestAccountDeletion()).toMatchObject({ ok: false })
    expect(signOut).not.toHaveBeenCalled()
    expect(await y.requestAccountDeletion()).toEqual(DONE)
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})
