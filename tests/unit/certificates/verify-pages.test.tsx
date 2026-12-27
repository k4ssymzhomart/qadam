import { screen, within } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement } from 'react'
import { renderToReadableStream } from 'react-dom/server.browser'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { RecentCheck } from '@/features/certificates/recent-checks'
import type { VerifyView } from '@/features/certificates/staff-types'
import type { Viewer } from '@/lib/auth/viewer'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl } from '../render'
import { broken, CODE, limited, revoked, unknown, valid } from './views'

// /verify/[code] and /verify?code= (P7-S2, docs/02 §7.16) [F4.3]: where a printed QR leads.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/verify',
  useRouter: () => ({ refresh: vi.fn(), back: vi.fn(), push: vi.fn() }),
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
const getViewer = vi.fn<() => Promise<Viewer | null>>()
vi.mock('@/lib/auth/viewer', () => ({ getViewer }))
vi.mock('@/features/certificates/actions', () => ({ goToCertificate: vi.fn() }))
const checks = {
  getVerifyView: vi.fn<(typed: string, locale: string, now: Date) => Promise<VerifyView>>(),
  trackCheck: vi.fn<(view: VerifyView, viewer: Viewer | null) => Promise<void>>(),
}
vi.mock('@/features/certificates/verify', () => checks)
vi.mock('@/features/certificates/components/recent-checks', () => ({
  RecentChecks: () => <p data-testid="verify-recent" />,
  RememberCheck: ({ check }: { check: RecentCheck }) => <i data-testid="remembers">{JSON.stringify(check)}</i>,
}))
const result = await import('@/app/(verify)/verify/[code]/page')
const form = await import('@/app/(verify)/verify/page')

const committee = { id: 'c', role: 'committee', isCommittee: true, deletionRequestedAt: null } as Viewer
const pupil = { id: 's', role: 'student', isCommittee: false, deletionRequestedAt: null } as Viewer
/** As the server draws it: the answer is an async component of its own */
async function draw(page: ReactElement) {
  const stream = await renderToReadableStream(inIntl(<ToastProvider>{page}</ToastProvider>))
  await stream.allReady
  document.body.innerHTML = await new Response(stream).text()
}
const open = async (part = CODE) =>
  draw(await result.default({ params: Promise.resolve({ code: part }), searchParams: Promise.resolve({}) }))
const ask = (query: Record<string, string | string[]>) =>
  form.default({ params: Promise.resolve({}), searchParams: Promise.resolve(query) })
const maybe = (id: string) => screen.queryByTestId(id)
const field = () => screen.getByTestId<HTMLInputElement>('verify-code-input')

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue(null)
  checks.getVerifyView.mockResolvedValue(valid)
})

describe('/verify/[code]: one address for a certificate', () => {
  it.each([
    ['small letters', 'qdm-7f3k-9x2m'],
    ['no dashes', 'QDM7F3K9X2M'],
    ['no prefix', '7F3K9X2M'],
    ['spaces', encodeURIComponent('QDM 7F3K 9X2M')],
    ['Cyrillic letters that look Latin', encodeURIComponent('QDM-7F3K-9Х2М')],
    ['the whole address of the page', encodeURIComponent(`https://qadam.test/verify/${CODE}`)],
  ])('%s: leads there, and nothing is checked before', async (_, part) => {
    await expect(open(part)).rejects.toThrow(`REDIRECT /verify/${CODE}`)
    expect(checks.getVerifyView).not.toHaveBeenCalled()
  })

  it('O is a zero, I and L are a one', async () => {
    await expect(open('QDM-O0I1-L000')).rejects.toThrow('REDIRECT /verify/QDM-0011-1000')
  })

  it('the right one is checked and counted once, with the reader', async () => {
    getViewer.mockResolvedValue(pupil)
    await open()
    expect(checks.getVerifyView.mock.calls.map(([typed, locale]) => [typed, locale])).toEqual([[CODE, 'ru']])
    expect(checks.trackCheck.mock.calls).toEqual([[valid, pupil]])
  })
})

it('the title of the tab is the same for every code, and the page asks nobody for it', async () => {
  expect(await result.generateMetadata()).toEqual({ title: `${ru.verify.resultTitle} · Qadam` })
  expect(await form.generateMetadata()).toEqual({ title: `${ru.verify.title} · Qadam` })
  expect(checks.getVerifyView).not.toHaveBeenCalled()
})

describe('/verify/[code]: what can be done next', () => {
  const status = () => maybe('verify-result')?.dataset.status
  const inks = () => [...document.querySelectorAll<HTMLElement>('[data-variant=ink]')].map(textOf)

  it.each([valid, revoked])('$status: another one', async (view) => {
    checks.getVerifyView.mockResolvedValue(view)
    await open()
    expect([status(), inks()]).toEqual([view.status, [ru.verify.another]])
    expect(screen.getByRole('link', { name: ru.verify.another }).getAttribute('href')).toBe('/verify')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it.each([
    [CODE, CODE],
    ['QDM-7F3K-9', 'QDM-7F3K-9'], // half a code
    ['hello', ''],
    ['..%2Fadmin', ''],
  ])('unknown, %s: the code comes back into the field to be corrected, other words do not', async (part, typed) => {
    checks.getVerifyView.mockResolvedValue(unknown)
    await open(part)
    expect([status(), field().value, inks()]).toEqual(['not_found', typed, [ru.verify.submit]])
    expect(Boolean(screen.queryByText(ru.verify.notFound))).toBe(typed !== '')
  })

  it.each([limited, broken])('$status: the same question once more', async (view) => {
    checks.getVerifyView.mockResolvedValue(view)
    await open()
    expect([status(), inks(), maybe('verify-code-input')]).toEqual([view.status, [ru.ui.retry], null])
  })

  it('a guest reads what this site is; somebody signed in knows', async () => {
    const about = () => screen.queryByRole('link', { name: ru.verify.whatIsQadam.replace('{brand}', 'Qadam') })
    await open()
    expect(about()?.getAttribute('href')).toBe('/')
    getViewer.mockResolvedValue(pupil)
    await open()
    expect(about()).toBeNull()
  })
})

describe('/verify/[code]: the list of a committee', () => {
  const remembers = () => maybe('remembers') && (JSON.parse(maybe('remembers')!.textContent!) as RecentCheck)

  it('gets the code, the answer and the time', async () => {
    getViewer.mockResolvedValue(committee)
    await open()
    const [, , now] = checks.getVerifyView.mock.calls[0]!
    expect(remembers()).toEqual({ code: CODE, status: 'valid', checkedAt: valid.checkedAt, at: now.getTime() })
  })

  it.each([
    ['a guest', null, valid, CODE],
    ['a student', pupil, valid, CODE],
    ['a member who is leaving', { ...committee, deletionRequestedAt: '2026-12-27T00:00:00Z' } as Viewer, valid, CODE],
    ['a check without an answer', committee, limited, CODE],
    ['something that is no code', committee, unknown, 'hello'],
  ] as const)('gets nothing from %s', async (_, viewer, view, part) => {
    getViewer.mockResolvedValue(viewer)
    checks.getVerifyView.mockResolvedValue(view)
    await open(part)
    expect(maybe('verify-result')).not.toBeNull()
    expect(remembers()).toBeNull()
  })
})

describe('/verify?code=: the form, sent before the page has started', () => {
  it.each(['qdm7f3k9x2m', 'QDM-7F3K-9X2M', ' 7f3k 9x2m '])('%s leads to the certificate', async (code) => {
    await expect(ask({ code })).rejects.toThrow(`REDIRECT /verify/${CODE}`)
  })

  it('what is no code stays in the field, with a word about it', async () => {
    await draw(await ask({ code: 'QDM-7F3K' }))
    expect(field().value).toBe('QDM-7F3K')
    expect(screen.getByText(ru.verify.wrongFormat)).not.toBeNull()
  })

  it.each([[{}], [{ code: '' }], [{ next: '//elsewhere.test' }]])('%j: the empty form', async (query) => {
    await draw(await ask(query))
    expect([field().value, screen.queryByText(ru.verify.wrongFormat)]).toEqual(['', null])
  })

  it('the last checks stand there for a committee alone; the explanation for everybody', async () => {
    await draw(await ask({}))
    expect([maybe('verify-recent'), maybe('verify-how')?.textContent]).toEqual([null, ru.verify.how])
    getViewer.mockResolvedValue(committee)
    await draw(await ask({}))
    expect(within(screen.getByTestId('verify')).getByTestId('verify-recent')).not.toBeNull()
  })
})
