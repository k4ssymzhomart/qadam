import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { act, fireEvent, renderHook, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { Fragment, isValidElement, type ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { saveWorkDraft as SaveDraft } from '@/features/works/actions'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'
import { draftWork, ME, newWork, WORK } from './work-form'

// Who gets which screen at /projects/new and /projects/[id]/edit (P4-S1, P4-S6), and what their hooks hear from the browser.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
let request = new Headers()
vi.mock('next/headers', () => ({ headers: async () => request }))
const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), back: vi.fn() }
const stop = (what: string) => {
  throw new Error(what)
}
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  notFound: () => stop('NOT FOUND'),
  redirect: (to: string) => stop(to),
  useRouter: () => router,
}))
const STUDENT = { id: 'me', role: 'student', isStudentMember: true, membershipDeclined: false }
let viewer = STUDENT
const requireOnboarded = vi.fn(async () => viewer)
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded }))
const getWorkForm = vi.fn()
vi.mock('@/features/works/queries', () => ({ getWorkForm }))
const saveWorkDraft = vi.fn<typeof SaveDraft>()
vi.mock('@/features/works/actions', () => ({ saveWorkDraft }))
vi.mock('@/features/teams/actions', () => ({}))
const getSession = vi.fn()
const signedIn = (id: string | null) =>
  getSession.mockResolvedValue({ data: { session: id && { user: { id } } }, error: null })
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { getSession } }) }))
vi.mock('@/features/onboarding/components/confirm-school', () => ({
  ConfirmSchoolSheet: ({ open }: { open: boolean }) => <dialog open={open} data-testid="confirm-school" />,
}))

const PROJECTS = '@/app/(app)/(student)/projects'
const { default: NewWorkPage } = await import(`${PROJECTS}/new/page`)
const { default: EditWorkPage } = await import(`${PROJECTS}/[id]/edit/page`)
const { default: EditWorkLayout } = await import(`${PROJECTS}/[id]/edit/layout`)
const { WorkBuilder } = await import('@/features/works/components/work-builder')
const { WorkEditor } = await import('@/features/works/components/work-editor')
const { useRefreshBehind } = await import('@/features/works/components/use-refresh-behind')
const { useWorkDraft } = await import('@/features/works/components/use-work-draft')

type Search = Record<string, string | string[]>
const openNew = (search: Search = {}) => NewWorkPage({ searchParams: Promise.resolve(search) }) as Promise<ReactElement>
const params = (id: string) => ({ params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.resetAllMocks()
  requireOnboarded.mockImplementation(async () => viewer)
  viewer = STUDENT
  signedIn(ME)
  request = new Headers()
  localStorage.clear()
  getWorkForm.mockResolvedValue(newWork())
})

describe('/projects/new', () => {
  it('asks a student without a confirmed school for the code, and reads nothing', async () => {
    viewer = { ...STUDENT, isStudentMember: false }
    renderWithIntl(await openNew())
    expect(textOf(screen.getByTestId('work-needs-school'))).toContain(ru.projects.verifyBody)
    expect((screen.getByTestId('confirm-school') as HTMLDialogElement).open).toBe(true)
    expect(getWorkForm).not.toHaveBeenCalled()
  })

  it('begins a new work, also for a hackathon', async () => {
    expect((await openNew()).type).toBe(WorkBuilder)
    expect(getWorkForm).toHaveBeenLastCalledWith(STUDENT, { id: undefined, hackathonId: undefined }, 'ru')
    await openNew({ hackathon: WORK })
    expect(getWorkForm).toHaveBeenLastCalledWith(STUDENT, { id: undefined, hackathonId: WORK }, 'ru')
  })

  it('goes on with a draft of mine, and begins anew when the address is no such draft', async () => {
    getWorkForm.mockResolvedValue(draftWork())
    expect((await openNew({ draft: WORK })).type).toBe(WorkBuilder)
    getWorkForm.mockResolvedValue(null)
    await expect(openNew({ draft: WORK })).rejects.toThrow('/projects/new')
    getWorkForm.mockResolvedValue(newWork())
    for (const draft of ['1 or 1=1', '', ['a', 'b']]) {
      await expect(openNew({ draft })).rejects.toThrow('/projects/new')
      expect(getWorkForm).toHaveBeenLastCalledWith(STUDENT, { id: undefined, hackathonId: undefined }, 'ru')
    }
  })

  it('leaves a returned work, and the work of a teammate, to the editor', async () => {
    for (const form of [draftWork({ status: 'needs_revision' }), draftWork({ signature: null })]) {
      getWorkForm.mockResolvedValue(form)
      await expect(openNew({ draft: WORK })).rejects.toThrow(`/projects/${WORK}/edit`)
    }
  })

  it('stays the builder once the work is sent: the answer has to find it', async () => {
    getWorkForm.mockResolvedValue(draftWork({ status: 'submitted' }))
    expect((await openNew({ draft: WORK })).type).toBe(WorkBuilder)
  })
})

describe('/projects/[id]/edit', () => {
  const openLayout = () => EditWorkLayout({ ...params(WORK), children: <Fragment key="page" /> })

  it('is there for whoever may write in the work', async () => {
    getWorkForm.mockResolvedValue(draftWork())
    const page = await EditWorkPage(params(WORK))
    expect(isValidElement(page) && page.type).toBe(WorkEditor)
    expect(getWorkForm).toHaveBeenCalledWith(STUDENT, { id: WORK }, 'ru')
  })

  it('says «not found» to everybody else, and does not ask the database about nonsense', async () => {
    getWorkForm.mockResolvedValue(null)
    await expect(EditWorkPage(params(WORK))).rejects.toThrow('NOT FOUND')
    getWorkForm.mockClear()
    await expect(EditWorkPage(params('new'))).rejects.toThrow('NOT FOUND')
    expect(getWorkForm).not.toHaveBeenCalled()
  })

  it('answers a visit by address with a 404, and does not hold up a tap in the app', async () => {
    getWorkForm.mockResolvedValue(null)
    await expect(openLayout()).rejects.toThrow('NOT FOUND')
    request = new Headers({ 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'empty' }) // through the service worker
    await expect(openLayout()).rejects.toThrow('NOT FOUND')
    request = new Headers({ 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' })
    await expect(openLayout()).resolves.toBeTruthy()
  })
})

describe('what the browser says', () => {
  const visit = (path: string) => window.history.pushState({}, '', path)

  /** Until every listener has heard of it */
  const goBack = () =>
    act(
      () =>
        new Promise<void>((heard) => {
          window.addEventListener('popstate', () => heard(), { once: true })
          window.history.back()
        }),
    )

  it('the page behind the form is read again on «back», not while somebody goes from step to step', async () => {
    for (const path of ['/projects', '/projects/new', '/projects/new#step=text']) visit(path)
    // The router hears of it first, and takes the page away before the page itself is told
    let unmount = () => {}
    const first = () => void (window.location.pathname === '/projects' && unmount())
    window.addEventListener('popstate', first)
    unmount = renderHook(() => useRefreshBehind()).unmount
    await goBack()
    expect([window.location.pathname, router.refresh.mock.calls.length]).toEqual(['/projects/new', 0])
    await goBack()
    expect([window.location.pathname, router.refresh.mock.calls.length]).toEqual(['/projects', 1])
    window.removeEventListener('popstate', first)
  })

  const type = (title: string) => {
    const { result, unmount } = renderHook(({ busy }) => useWorkDraft(draftWork(), busy), {
      initialProps: { busy: false },
    })
    act(() => result.current[1].change({ title }))
    return { draft: () => result.current[0], saver: result.current[1], unmount }
  }
  const leaves = () => !fireEvent(window, new Event('beforeunload', { cancelable: true }))

  it('a tab that is closed asks only while something is not saved or a file is on its way', async () => {
    saveWorkDraft.mockResolvedValue({ ok: true, data: { id: WORK, version: 'v1' } })
    const { result, rerender } = renderHook(({ busy }) => useWorkDraft(draftWork(), busy), {
      initialProps: { busy: false },
    })
    expect(leaves()).toBe(false)
    act(() => result.current[1].change({ title: 'Новое название' }))
    expect(leaves()).toBe(true)
    await act(async () => void (await result.current[1].flush()))
    expect(leaves()).toBe(false)
    rerender({ busy: true })
    expect(leaves()).toBe(true)
  })

  it('a phone that hides the tab saves at once: it may close it', async () => {
    saveWorkDraft.mockResolvedValue({ ok: true, data: { id: WORK, version: 'v1' } })
    type('Новое название')
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    expect(saveWorkDraft).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'Новое название' }))
    hidden.mockRestore()
  })

  it.each([
    ['somebody has signed out', null],
    ['somebody else has signed in', 'dana'],
  ])('%s in another tab: the text stays, and is saved once the account is back', async (_, id) => {
    signedIn(id)
    saveWorkDraft.mockResolvedValue({ ok: true, data: { id: WORK, version: 'v1' } })
    const { draft, saver } = type('Новое название')
    await act(async () => void (await saver.flush()))
    expect(draft()).toMatchObject({ save: 'refused', refusal: { key: 'projects.builder.signedOut' } })
    expect(draft().values.title).toBe('Новое название')
    expect(saveWorkDraft).not.toHaveBeenCalled() // it would lead to /login, which clears the device

    const look = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    signedIn(ME)
    await look()
    expect([draft().save, draft().dirty]).toEqual(['saved', false])
    await look()
    expect(saveWorkDraft).toHaveBeenCalledOnce() // nothing is left to save
  })

  it('a session that cannot be refreshed without a connection is not taken for a lost one', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError('offline', 0) })
    saveWorkDraft.mockRejectedValue(new TypeError('Failed to fetch'))
    const { draft, saver } = type('Новое название')
    await act(async () => void (await saver.flush()))
    expect([draft().save, draft().refusal]).toEqual(['failed', null]) // and it is tried again by itself
  })

  it('a connection that is gone ends the waiting, and one that is back saves the rest', async () => {
    saveWorkDraft.mockReturnValueOnce(new Promise(() => {})) // no answer will come
    const { draft, saver } = type('Новое название')
    let answer: string | null | undefined
    await act(async () => void saver.flush().then((id) => (answer = id)))
    expect([draft().save, answer]).toEqual(['saving', undefined])
    await act(async () => void window.dispatchEvent(new Event('offline')))
    expect([draft().save, answer]).toEqual(['failed', null])
    saveWorkDraft.mockResolvedValue({ ok: true, data: { id: WORK, version: 'v2' } })
    await act(async () => void window.dispatchEvent(new Event('online')))
    expect([draft().save, draft().dirty]).toEqual(['saved', false])
  })
})
