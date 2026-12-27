import type { ReactElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import type * as Queries from '@/features/attendance/queries'

// /teacher/initiatives/[id]: the certificates of the confirmed rows go to the curators of the action and to nobody else
// (P7-S6). The board itself has its tests in p3/attendance-board.test.tsx and staff-screens.test.tsx.
const ID = '55555555-5555-4555-8555-555555555555'
const viewer = { id: 'u-1', isStaff: true }
const view = { mode: 'curator', status: 'completed', certificatesIssued: 2, grants: [], endsAt: '2026-12-27T10:00:00Z' }
let board: object | null
const found = { 's-1': { code: 'QDM-7K4M-2F9X' } }
const getInitiativeCertificates = vi.fn(async () => found)
const AttendanceBoard = () => null
const NotCurator = () => null
vi.mock('next-intl/server', () => ({ getLocale: async () => 'kk', getTranslations: async () => (key: string) => key }))
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded: async () => viewer, staffGate: () => null }))
vi.mock('@/features/attendance/queries', () => ({ getAttendanceBoard: async () => board }) as unknown as typeof Queries)
vi.mock('@/features/certificates/awards', () => ({ getInitiativeCertificates }))
vi.mock('@/features/attendance/components/attendance-board', () => ({ AttendanceBoard }))
vi.mock('@/features/attendance/components/not-curator', () => ({ NotCurator }))
vi.mock('@/features/volunteer/queries', () => ({}))
vi.mock('@/features/volunteer/components/initiative-form-screen', () => ({ InitiativeFormScreen: () => null }))
vi.mock('@/features/volunteer/components/proposal-page', () => ({ ProposalPage: () => null }))
vi.mock('@/features/volunteer/components/refresh-on-return', () => ({ RefreshOnReturn: () => null }))
vi.mock('@/components/shell/no-access-screen', () => ({ NoAccess: () => null }))
const { default: InitiativePage } = await import('@/app/(app)/(teacher)/teacher/initiatives/[id]/page')

const open = async (over: object = {}) => {
  board = { ...view, ...over }
  const props = { params: Promise.resolve({ id: ID }), searchParams: Promise.resolve({}) }
  const { type, props: given } = (await InitiativePage(props)) as ReactElement<{ certificates?: object }>
  return { type, certificates: given.certificates }
}
beforeEach(() => getInitiativeCertificates.mockClear())

it('a curator gets them, in the language of the page', async () => {
  expect(await open()).toEqual({ type: AttendanceBoard, certificates: found })
  expect(getInitiativeCertificates.mock.calls).toEqual([[viewer, ID, 'kk']])
})

it.each([
  ['before anything is confirmed', { certificatesIssued: 0 }, AttendanceBoard],
  ['for a reader who is no curator', { notCurator: true }, NotCurator],
  ['for somebody who only marks', { mode: 'coordinator' }, AttendanceBoard],
])('%s nobody asks for them', async (_, over, type) => {
  expect(await open(over)).toEqual({ type, certificates: undefined })
  expect(getInitiativeCertificates).not.toHaveBeenCalled()
})
