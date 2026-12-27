import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The proxy lets Server Actions through (src/lib/supabase/proxy.ts), so each one has to notice by itself that nobody is
// signed in: before it touches the database, and with a redirect to /login that the page can follow.
const touched: string[] = []
const touch = (what: string) => {
  touched.push(what)
  throw new Error(`database reached without a session: ${what}`)
}
/** A supabase-js query: building one sends nothing, awaiting it does. */
const query = (what: string) => {
  const builder: Record<string, unknown> = { then: () => touch(what) }
  for (const step of ['select', 'insert', 'update', 'eq', 'maybeSingle']) builder[step] = () => builder
  return builder
}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'qadam.test' }),
  cookies: async () => ({ get: () => undefined, has: () => true, set: () => {}, delete: () => {} }),
}))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh: () => {} }))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru', getTranslations: async () => (key: string) => key }))
vi.mock('@/features/analytics/track', () => ({ track: () => touch('track') }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: () => touch('telegram') }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => touch('service role') }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: null, error: null }),
      getUser: async () => ({ data: { user: null }, error: { name: 'AuthSessionMissingError' } }),
      updateUser: () => touch('updateUser'),
      signOut: async () => ({ error: null }),
    },
    rpc: (name: string) => query(`rpc ${name}`),
    from: (table: string) => query(`table ${table}`),
  }),
}))

const modules = {
  'src/app/dev/actions.ts': await import('@/app/dev/actions'),
  'src/features/admin/actions.ts': await import('@/features/admin/actions'),
  'src/features/analytics/actions.ts': await import('@/features/analytics/actions'),
  'src/features/attendance/actions.ts': await import('@/features/attendance/actions'),
  'src/features/auth/actions.ts': await import('@/features/auth/actions'),
  'src/features/certificates/actions.ts': await import('@/features/certificates/actions'),
  'src/features/committee/actions.ts': await import('@/features/committee/actions'),
  'src/features/hackathons/actions.ts': await import('@/features/hackathons/actions'),
  'src/features/notifications/actions.ts': await import('@/features/notifications/actions'),
  'src/features/onboarding/actions.ts': await import('@/features/onboarding/actions'),
  'src/features/privacy/actions.ts': await import('@/features/privacy/actions'),
  'src/features/profile/actions.ts': await import('@/features/profile/actions'),
  'src/features/reports/actions.ts': await import('@/features/reports/actions'),
  'src/features/reviews/actions.ts': await import('@/features/reviews/actions'),
  'src/features/search/actions.ts': await import('@/features/search/actions'),
  'src/features/teams/actions.ts': await import('@/features/teams/actions'),
  'src/features/reviews/decide-student.ts': await import('@/features/reviews/decide-student'),
  'src/features/volunteer/actions.ts': await import('@/features/volunteer/actions'),
  'src/features/works/actions.ts': await import('@/features/works/actions'),
}

/**
 * For signed-out people too: signing in and out, the language, events that say nothing without a session, and the files of
 * the showcase.
 */
const OPEN = new Set(
  [
    'startGoogle sendEmailCode verifyEmailCode signInWithPassword signUpWithPassword resendConfirmation',
    'requestPasswordReset signOut setLocale setPseudoLocale trackClientEvent pingActivity getPublicWorkFileUrl goToCertificate',
  ].flatMap((names) => names.split(' ')),
)

const id = '11111111-1111-4111-8111-111111111111'
const person = { firstName: 'A', lastName: 'B', consent: true }
/** Input that passes validation, so that the session check is what answers. */
const INPUT: Record<string, unknown> = {
  updatePassword: { password: 'correct horse' },
  completeOnboarding: { role: 'student', ...person, schoolId: id, grade: 9 },
  checkInvite: { code: 'KOM-DEMO-0001' },
  saveInterests: { interests: [] },
  submitSchoolJoinCode: { code: 'BINOM1' },
  reapplyTeacher: {},
  saveSignature: { display: 'anonymous' },
  savePseudonym: { pseudonym: 'Walker 1' },
  setCommitteeVisibility: { visible: true },
  updateAvatarPreset: { preset: null },
  updateSkills: { skills: [] },
  updateTeacherCard: { displayName: 'A', staffTitle: '', subjects: [] },
  updateLegalName: { firstName: 'A', lastName: 'B', patronymic: '' },
  setTeacherStatus: { userId: id, status: 'verified' },
  setUserRole: { userId: id, role: 'teacher' },
  approveDeputy: { userId: id },
  searchStudents: { query: '', offset: 0 },
  openStudent: { userId: id },
  verifyStudent: { userId: id, verified: true },
  setStudentGrade: { userId: id, grade: 9 },
  recordGuardianConsent: { userId: id, granted: false },
  rotateJoinCode: {},
  grantCoordinator: { userId: id, scope: 'school', until: '2030-01-01T10:00' },
  revokeCoordinator: { grantId: id },
  createCommitteeInvite: { institution: 'NU', maxUses: 1, validDays: 1 },
  revokeCommitteeInvite: { inviteId: id },
  revokeCommitteeMember: { userId: id },
  upsertSchool: { nameRu: 'AB', slug: 'ab', emailDomains: '', requireGuardianConsent: true, isActive: false },
  confirmUserEmail: { userId: id },
  countInitiatives: { query: 'when=week' },
  joinInitiative: { initiativeId: id, entry: 'feed' },
  leaveInitiative: { initiativeId: id },
  disputeHours: { signupId: id, message: 'Was there longer' },
  saveInitiative: { intent: 'draft' },
  decideProposal: { initiativeId: id, decision: 'approve', version: 'v1', grantOrganizer: false },
  cancelInitiative: { initiativeId: id, reason: 'Rain' },
  deleteDraft: { initiativeId: id, workId: id }, // of volunteer and of works
  grantInitiativeCoordinator: { initiativeId: id, userId: id },
  revokeCoordinatorGrant: { grantId: id },
  confirmAttendance: { initiativeId: id },
  setSignupHours: { signupId: id, hours: 2, reason: 'Left early' },
  adjustHours: { signupId: id, hours: 2, note: 'Left early' },
  raiseCapacity: { initiativeId: id },
  saveWorkDraft: { type: 'project', title: 'Clean water' },
  attachWorkFile: {
    workId: id,
    storagePath: `${id}/${id}.pdf`,
    fileName: 'Report.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1,
    sortOrder: 1,
  },
  renameWorkFile: { fileId: id, fileName: 'Report' },
  reorderWorkFiles: { workId: id, orderedIds: [id] },
  removeWorkFile: { fileId: id },
  setWorkCover: { workId: id, coverPath: null },
  getWorkFileUrl: { workId: id, fileId: id },
  submitWork: { workId: id, version: '2026-12-26T10:00:00+00:00', noSurnameConfirmed: false },
  withdrawWork: { workId: id },
  setWorkPrivacy: { workId: id, visibility: 'school' },
  createReport: { targetType: 'work', targetId: id, reason: 'spam' },
  hideReportedWork: { workId: id, reason: 'Personal data' },
  keepReportedItem: { targetType: 'work', targetId: id },
  showWorkAgain: { workId: id },
  reviewWork: {
    workId: id,
    expected: 'submitted',
    version: '2026-12-26T10:00:00+00:00',
    decision: 'reviewed',
    grade: 5,
    defended: false,
  },
  toggleShortlist: { studentId: id, on: true },
  saveShortlistNote: { studentId: id, note: 'x' },
  loadMoreStudents: { query: {}, offset: 0 },
  countCommitteeResults: { query: {} },
  searchAll: { q: 'water', section: 'all' },
  createTeamCall: { name: 'AB', about: '', roles: [{ preset: 'designer', slots: 1 }], context: 'work' },
  updateTeamRoles: { teamId: id, roles: [] },
  setRecruiting: { teamId: id, isRecruiting: false },
  applyToTeam: { teamId: id },
  withdrawApplication: { applicationId: id },
  decideApplication: { applicationId: id, accept: true },
  leaveTeam: { teamId: id },
  removeMember: { teamId: id, userId: id },
  transferLead: { teamId: id, newOwnerId: id },
  saveHackathon: {
    title: 'Hack',
    summary: '',
    description: '',
    registrationOpensAt: '',
    registrationClosesAt: '',
    startsAt: '2030-01-01T10:00',
  decideStudent: { userId: id, verified: true },
    endsAt: '2030-01-02T10:00',
    submissionDeadline: '',
    minTeamSize: 2,
    maxTeamSize: 5,
    maxTeams: null,
    partnerId: null,
    visibility: 'school',
  },
  deleteHackathon: { id },
  setHackathonStatus: { hackathonId: id, status: 'in_progress' },
  registerTeam: { hackathonId: id, teamId: id },
  unregisterTeam: { hackathonId: id, teamId: id },
  ensureMaterialsWork: { hackathonId: id, teamId: id },
  submitFinalMaterials: {
    hackathonId: id,
    teamId: id,
    workId: id,
    version: '2026-12-26T10:00:00+00:00',
    noSurnameConfirmed: true,
  },
}

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

const guarded = Object.values(modules)
  .flatMap((m) => Object.entries(m) as [string, (input?: unknown) => Promise<unknown>][])
  .filter(([name]) => !OPEN.has(name))

beforeEach(() => {
  touched.length = 0
})

describe('Server Actions without a session', () => {
  it('knows every file with Server Actions', () => {
    const files = walk('src')
      .filter((f) => /\.tsx?$/.test(f) && /^\s*['"]use server['"]/m.test(readFileSync(f, 'utf8')))
      .map((f) => relative(process.cwd(), f))
    expect(files.sort()).toEqual(Object.keys(modules))
  })

  it.each(guarded)('%s sends the person to /login', async (name, action) => {
    await expect(action(INPUT[name]), `${name}: give it valid input here, or add it to OPEN`).rejects.toThrow(
      /^REDIRECT \/login/,
    )
    expect(touched).toEqual([])
  })

  it('the open ones that a page of the app calls stay silent', async () => {
    await modules['src/features/analytics/actions.ts'].pingActivity()
    await modules['src/features/analytics/actions.ts'].trackClientEvent('app_opened', {}, false)
    expect(await modules['src/features/profile/actions.ts'].setLocale('kk')).toEqual({ ok: true, data: undefined })
    expect(touched).toEqual([])
  })

  it('a file of the showcase is asked for with `showcase_work` and nothing else', async () => {
    const { getPublicWorkFileUrl } = modules['src/features/works/actions.ts']
    await expect(getPublicWorkFileUrl({ workId: id, fileId: id })).rejects.toThrow('rpc showcase_work')
    expect(touched).toEqual(['rpc showcase_work'])
  })
})
