import { act, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { CampaignAdmin } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'
import { campaign, listItem, presenter, scan, SCHOOL, settings } from './admin-samples'

// Who sees what on the pages of the campaigns (P6-S1, P6-S6). Whose campaign it is, is up to the queries and the database.
vi.mock('next-intl/server', () => ({
  getTranslations: async (options: never) => {
    const { locale = 'ru', namespace } = typeof options === 'object' ? options : { namespace: options }
    return createTranslator({ locale, messages: ru, namespace })
  },
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  notFound: () => {
    throw new Error('NOT FOUND')
  },
  usePathname: () => '/admin/campaigns/binom',
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}))
vi.mock('@/i18n/more-texts', () => ({ MoreTexts: ({ children }: { children: ReactNode }) => children }))
let viewer: { role: string; isAdmin: boolean; isSchoolAdmin: boolean }
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded: async () => viewer }))
const queries = vi.hoisted(() => ({
  getCampaignList: vi.fn(),
  getCampaignFormOptions: vi.fn(),
  getCampaignAdmin: vi.fn(),
  getPresenter: vi.fn(),
}))
vi.mock('@/features/launch/queries', () => queries)
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ rpc: () => ({ abortSignal: () => new Promise(() => {}) }) }),
}))
vi.mock('@/features/launch/presenter-actions', () => ({ readPresenterWords: async () => null }))
vi.mock('@/features/launch/actions', () => ({}))
vi.mock('@/features/admin/actions', () => ({}))
vi.mock('@/components/shell/language-switcher', () => ({ LanguageSwitcher: () => null }))

const { default: ListPage, generateMetadata: listMeta } = await import('@/app/(app)/(admin)/admin/campaigns/page')
const { default: CampaignPage, generateMetadata: pageMeta } =
  await import('@/app/(app)/(admin)/admin/campaigns/[slug]/page')
const { default: ScreenPage, generateMetadata: screenMeta } =
  await import('@/app/(app)/(admin)/admin/campaigns/[slug]/screen/page')

const people = {
  admin: { role: 'admin', isAdmin: true, isSchoolAdmin: false },
  deputy: { role: 'teacher', isAdmin: false, isSchoolAdmin: true },
  teacher: { role: 'teacher', isAdmin: false, isSchoolAdmin: false },
  student: { role: 'student', isAdmin: false, isSchoolAdmin: false },
  committee: { role: 'committee', isAdmin: false, isSchoolAdmin: false },
}
const params = Promise.resolve({ slug: 'binom' })
const list = () => ListPage()
const one = () => CampaignPage({ params, searchParams: Promise.resolve({}) })
const wall = (search: Record<string, string> = {}) => ScreenPage({ params, searchParams: Promise.resolve(search) })
const open = async (who: keyof typeof people, page: () => Promise<ReactNode>) => {
  viewer = people[who]
  const view = renderWithIntl(<ToastProvider>{(await page()) as ReactElement}</ToastProvider>)
  await act(async () => {})
  return view
}
const has = (testId: string) => screen.queryAllByTestId(testId).length > 0
/** What the query gives the admin, and what it leaves out for the deputy head */
const full = (over: Partial<CampaignAdmin> = {}) =>
  campaign({ settings: settings(), testData: { coupons: 14, scans: 37 }, scans: [scan(1)], ...over })

beforeEach(() => {
  vi.clearAllMocks()
  queries.getCampaignList.mockResolvedValue([listItem()])
  queries.getCampaignFormOptions.mockResolvedValue({ schools: [{ id: SCHOOL, name: 'BINOM' }], initiatives: [] })
  queries.getCampaignAdmin.mockResolvedValue(full())
  queries.getPresenter.mockResolvedValue(presenter())
})

describe('everybody else', () => {
  it.each(['teacher', 'student', 'committee'] as const)(
    'a %s gets the page that explains, and nothing is read',
    async (who) => {
      for (const page of [list, one, wall]) {
        const view = await open(who, page)
        expect(has('no-access')).toBe(true)
        view.unmount()
      }
      for (const query of Object.values(queries)) expect(query).not.toHaveBeenCalled()
    },
  )

  it('the campaign of another school: explained too, on the page and on the wall', async () => {
    queries.getCampaignAdmin.mockResolvedValue('forbidden')
    queries.getPresenter.mockResolvedValue('forbidden')
    for (const page of [one, wall]) {
      const view = await open('deputy', page)
      expect(has('no-access')).toBe(true)
      expect(has('campaign') || has('presenter-screen')).toBe(false)
      view.unmount()
    }
  })

  it('an address that is none', async () => {
    queries.getCampaignAdmin.mockResolvedValue(null)
    queries.getPresenter.mockResolvedValue(null)
    await expect(open('admin', one)).rejects.toThrow('NOT FOUND')
    await expect(open('deputy', wall)).rejects.toThrow('NOT FOUND')
  })
})

describe('/admin/campaigns', () => {
  it('only the admin makes a new one', async () => {
    const view = await open('admin', list)
    expect(has('campaign-new')).toBe(true)
    view.unmount()
    await open('deputy', list)
    expect(has('campaign-new')).toBe(false)
    expect(has('campaign-row')).toBe(true)
  })

  it('an empty list tells the deputy head who makes them; the admin sees the button', async () => {
    queries.getCampaignList.mockResolvedValue([])
    const hint = ru.launch.admin.emptySchool.replace('{brand}', 'Qadam')
    const view = await open('deputy', list)
    expect(screen.getByTestId('campaigns-empty').textContent).toContain(hint)
    view.unmount()
    await open('admin', list)
    expect(screen.getByTestId('campaigns-empty').textContent).not.toContain(hint)
  })
})

describe('/admin/campaigns/[slug]', () => {
  const cards = () =>
    screen
      .getAllByTestId(/^campaign-(status|live-stats|coordinators|probe|find|settings|danger|export)$/)
      .map((card) => card.dataset.testid!.replace('campaign-', ''))

  it('for the admin: the cards in the order of a phone, back to the list', async () => {
    await open('admin', one)
    expect(cards()).toEqual(['status', 'live-stats', 'coordinators', 'probe', 'find', 'settings', 'danger', 'export'])
    expect(document.querySelector('a[href="/admin/campaigns"]')).toBeTruthy()
  })

  it('for the deputy head: neither the settings nor the danger zone, back to the school hub', async () => {
    queries.getCampaignAdmin.mockResolvedValue(campaign({ status: 'closed', state: 'stopped' }))
    await open('deputy', one)
    expect(cards()).toEqual(['status', 'live-stats', 'coordinators', 'probe', 'find', 'export'])
    expect(has('campaign-switch-reopen')).toBe(false)
    expect(queries.getCampaignFormOptions).not.toHaveBeenCalled()
    expect(document.querySelector('a[href="/teacher/school?view=campaigns"]')).toBeTruthy()
  })
})

describe('/admin/campaigns/[slug]/screen', () => {
  it('the wall for both, and with ?print=1 the poster', async () => {
    for (const who of ['admin', 'deputy'] as const) {
      const view = await open(who, wall)
      expect(has('presenter-screen')).toBe(true)
      expect(has('campaign-poster')).toBe(false)
      view.unmount()
    }
    await open('admin', () => wall({ print: '1' }))
    expect(has('campaign-poster')).toBe(true)
    expect(has('presenter-screen')).toBe(false)
  })
})

it('no title names a campaign: it would stay in the history of the browser', async () => {
  for (const meta of [listMeta, pageMeta, screenMeta])
    expect((await meta()).title).toBe(`${ru.launch.admin.listTitle} · Qadam`)
})
