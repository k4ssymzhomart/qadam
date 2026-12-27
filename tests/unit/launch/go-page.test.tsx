import { screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClaimNow } from '@/features/launch/components/claim-now'
import type { GoForm } from '@/features/launch/components/go-form'
import type { LastStep } from '@/features/launch/components/last-step'
import type { GoViewer, LandingCampaign } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// /go/[slug] (P6-S7, docs/04 §4.2): who sees what in which state. The page only reads: nothing it calls can give out a coupon.
const fake = vi.hoisted(() => ({ campaign: vi.fn(), viewer: vi.fn(), agent: '' }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'user-agent': fake.agent }) }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
  notFound: () => {
    throw new Error('NOT FOUND')
  },
}))
vi.mock('@/i18n/more-texts', () => ({ MoreTexts: ({ children }: { children: ReactNode }) => children }))
vi.mock('@/components/shell/public-shell', () => ({
  PublicShell: ({ children, ...props }: { children: ReactNode }) => (
    <div data-testid="public" data-props={JSON.stringify(props)}>
      {children}
    </div>
  ),
}))
vi.mock('@/components/shell/focused-shell', () => ({
  FocusedShell: ({ children }: { children: ReactNode }) => <div data-testid="focused">{children}</div>,
}))
vi.mock('@/features/auth/actions', () => ({ signOut: vi.fn() }))
vi.mock('@/features/profile/actions', () => ({ setLocale: vi.fn() }))
vi.mock('@/features/launch/queries', () => ({ getCampaignForGo: fake.campaign, getGoViewer: fake.viewer }))
vi.mock('@/features/launch/components/go-attribution', () => ({
  GoAttribution: ({ slug, src }: { slug: string; src: string }) => (
    <i data-testid="visit" data-slug={slug} data-src={src} />
  ),
}))
vi.mock('@/features/launch/components/claim-now', () => ({
  ClaimNow: ({ slug, opensAt, values, account }: ComponentProps<typeof ClaimNow>) => (
    <section data-testid="claim" data-slug={slug} data-opens={opensAt} data-time={values.time}>
      {account}
    </section>
  ),
}))
vi.mock('@/features/launch/components/go-form', () => ({
  GoForm: ({ slug, school, agent, error, children }: ComponentProps<typeof GoForm>) => (
    <section data-testid="form" data-slug={slug} data-school={school} data-app={agent.app} data-error={error}>
      {children}
    </section>
  ),
}))
vi.mock('@/features/launch/components/last-step', () => ({
  LastStep: ({ firstName, lastName, account, ribbon }: ComponentProps<typeof LastStep>) => (
    <section data-testid="last-step" data-names={`${firstName} ${lastName}`} data-account={account}>
      {ribbon}
    </section>
  ),
}))
const { default: GoPage, generateMetadata } = await import('@/app/(public)/go/[slug]/page')
const { default: GoNotFound } = await import('@/app/(public)/go/[slug]/not-found')

const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
const campaign = (over: Partial<LandingCampaign> = {}) =>
  ({
    id: 'campaign-1',
    slug: 'binom',
    title: 'Запуск',
    school: { ru: 'Школа BINOM', kk: null, en: null },
    prize: { ru: '1 позиция в буфете', kk: null, en: null },
    place: { ru: 'Буфет', kk: null, en: null },
    isTest: false,
    status: 'live',
    registration_starts_at: at(-60),
    registration_ends_at: at(60),
    redeem_ends_at: at(180),
    issuance_paused: false,
    max_coupons: 300,
    issued_count: 12,
    partners: [{ ru: 'BI Group', kk: null, en: null }],
    ...over,
  }) as LandingCampaign
const WHO = {
  signedIn: true,
  onboarded: true,
  firstName: 'Аружан',
  lastName: 'Сейтқали',
  email: 'a@example.test',
  couponExists: false,
} as const
const NEW = { ...WHO, onboarded: false } as const
const given = (over: Partial<LandingCampaign> | null, viewer: GoViewer = { signedIn: false }) => {
  fake.campaign.mockResolvedValue(over && campaign(over))
  fake.viewer.mockResolvedValue(viewer)
}
const props = (search: Record<string, string | string[]> = {}) => ({
  params: Promise.resolve({ slug: 'binom' }),
  searchParams: Promise.resolve(search),
})
// The landing is a Server Component of its own: resolved here as Next does it
async function resolved(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolved))
  if (!node || typeof node !== 'object' || !('props' in node)) return node
  const element = node as ReactElement<{ children?: ReactNode }>
  if (typeof element.type === 'function' && element.type.constructor.name === 'AsyncFunction')
    return resolved(await (element.type as (props: object) => Promise<ReactNode>)(element.props))
  if (element.props.children === undefined) return element
  const { cloneElement } = await import('react')
  return cloneElement(element, {}, ...[await resolved(element.props.children)].flat())
}
const open = async (search?: Record<string, string | string[]>) =>
  renderWithIntl((await resolved(await GoPage(props(search)))) as ReactElement)

const { go, profile } = ru.launch
const words = () => screen.getByTestId('go-state')
const EMPTY_STATES: [string, Partial<LandingCampaign>][] = [
  ['out_of_stock', { issued_count: 300 }],
  ['issuing_ended', { registration_ends_at: at(-1) }],
  ['stopped', { status: 'closed' }],
]

beforeEach(() => {
  vi.clearAllMocks()
  fake.agent = 'Mozilla/5.0 (Linux; Android 16; Pixel 7) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36'
})

describe('the title of the tab', () => {
  it('says what it is, without the name of a person or a campaign', async () => {
    given({})
    expect((await generateMetadata(props())).title).toBe('Купон в буфет · Qadam')
    given(null)
    expect((await generateMetadata(props())).title).toBe('Акция не найдена · Qadam')
  })
})

describe('a guest', () => {
  it('open: what there is to win, how many are left, the form, and the ways for others', async () => {
    given({})
    await open()
    expect(words().dataset.state).toBe('open')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(go.title)
    expect(textOf(words())).toContain('1 позиция в буфете')
    expect(textOf(screen.getByTestId('go-remaining'))).toContain('288')
    expect(screen.getByTestId('form').dataset).toMatchObject({ slug: 'binom', school: 'Школа BINOM' })
    expect(screen.getByTestId('go-have-account').getAttribute('href')).toBe('/login?next=/go/binom')
    expect(screen.getByRole('link', { name: profile.teacher }).getAttribute('href')).toBe('/signup?role=teacher')
    expect(screen.getAllByRole('listitem').map(textOf)).toEqual(expect.arrayContaining([go.how1, go.how2, go.how3]))
    expect(textOf(screen.getByTestId('go-landing'))).toContain('BI Group')
    expect(screen.queryByTestId('go-test-ribbon')).toBeNull()
    expect(screen.getByTestId('visit').dataset).toMatchObject({ slug: 'binom', src: 'screen' })
  })

  it.each<[string, Partial<LandingCampaign>, string]>([
    ['not_started', { registration_starts_at: at(1) }, go.notStartedBody],
    ['paused', { issuance_paused: true }, go.pausedBody],
  ])('%s: other words, and the form is still there', async (state, over, body) => {
    given(over)
    await open()
    expect(words().dataset.state).toBe(state)
    expect(textOf(words())).toContain(body)
    expect(screen.getByTestId('form')).toBeTruthy()
  })

  it('a start on another day has its date', async () => {
    given({ registration_starts_at: '2099-12-28T05:55:00Z' })
    await open()
    expect(textOf(screen.getByRole('heading', { level: 1 }))).toBe('Купоны откроются 28.12 в 10:55')
  })

  it.each(EMPTY_STATES)('%s: no form, one way on, and the way in for those who have a coupon', async (state, over) => {
    given(over)
    await open({ auth_error: 'google' })
    expect(words().dataset.state).toBe(state)
    expect(screen.queryByTestId('form')).toBeNull()
    expect(screen.queryByTestId('go-remaining')).toBeNull()
    expect(document.querySelectorAll('[data-variant=ink]')).toHaveLength(1)
    expect(document.querySelector('[data-variant=ink]')?.getAttribute('href')).toBe(
      state === 'out_of_stock' ? '/signup?role=student' : '/',
    )
    expect(screen.getByTestId('go-have-account')).toBeTruthy()
  })

  it('no limit: nothing to count', async () => {
    given({ max_coupons: null })
    await open()
    expect(screen.queryByTestId('go-remaining')).toBeNull()
  })

  it('a test says so; a school without a name leaves no empty tag', async () => {
    given({ isTest: true, school: { ru: '', kk: null, en: null } })
    await open()
    expect(textOf(screen.getByTestId('go-test-ribbon'))).toBe(go.testRibbon)
    expect(textOf(words())).not.toContain('×')
  })

  it.each([
    ['other_browser', 'other_browser'],
    ['google', 'google'],
    ['<script>', undefined],
    [['google', 'other_browser'], undefined],
  ])('?auth_error=%s → %s', async (auth_error, error) => {
    given({})
    await open({ auth_error, src: 'poster' })
    expect(screen.getByTestId('form').dataset.error).toBe(error)
    expect(screen.getByTestId('visit').dataset.src).toBe('poster')
  })

  it('inside another app the first page knows it already', async () => {
    fake.agent =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 400.0'
    given({})
    await open()
    expect(screen.getByTestId('form').dataset.app).toBe('Instagram')
  })
})

describe('no campaign', () => {
  it.each([
    ['an address nobody knows', null],
    ['a draft', { status: 'draft' } as Partial<LandingCampaign>],
  ])('%s is a real «not found»', async (_, over) => {
    given(over)
    await expect(open()).rejects.toThrow('NOT FOUND')
  })

  it('nobody is asked who they are when there is no campaign', async () => {
    given(null)
    await expect(open()).rejects.toThrow('NOT FOUND')
    expect(fake.viewer).not.toHaveBeenCalled()
  })

  it('says so, with a way home', async () => {
    renderWithIntl((await resolved(await GoNotFound())) as ReactElement)
    expect(words().dataset.state).toBe('not_found')
    expect(textOf(words())).toContain(go.notFoundTitle)
    expect(screen.getByRole('link', { name: go.home }).getAttribute('href')).toBe('/')
  })
})

describe('somebody who is signed in', () => {
  it.each<Partial<LandingCampaign>>([{}, { status: 'closed' }, { registration_ends_at: at(-1) }])(
    'with a coupon goes straight to it, whatever became of the campaign',
    async (over) => {
      given(over, { ...WHO, couponExists: true })
      await expect(open()).rejects.toThrow('REDIRECT /me/coupon?c=binom')
    },
  )

  it.each<[string, Partial<LandingCampaign>]>([
    ['open', {}],
    ['not started', { registration_starts_at: at(5) }],
  ])('without one, %s: the page asks for it; no form, and whose account it is', async (_, over) => {
    given(over, WHO)
    await open()
    expect(screen.getByTestId('claim').dataset.slug).toBe('binom')
    expect(textOf(screen.getByTestId('coupon-sign-out'))).toBe(go.signedInAs.replace('{name}', 'Аружан'))
    expect(screen.queryByTestId('form')).toBeNull()
    expect(screen.queryByTestId('go-have-account')).toBeNull()
  })

  it.each<[string, Partial<LandingCampaign>]>([...EMPTY_STATES, ['paused', { issuance_paused: true }]])(
    'without one, %s: said in words, nothing is asked for',
    async (state, over) => {
      given(over, WHO)
      await open()
      expect(screen.queryByTestId('claim')).toBeNull()
      expect(screen.getByTestId('coupon-state').dataset.state).toBe(state === 'stopped' ? 'issuing_ended' : state)
      expect(screen.getByTestId('coupon-sign-out')).toBeTruthy()
    },
  )

  it.each<Partial<LandingCampaign>>([{}, { registration_starts_at: at(5) }, { issuance_paused: true }])(
    'who has no account of ours yet gets «Последний шаг» with their names',
    async (over) => {
      given({ ...over, isTest: true }, NEW)
      await open()
      expect(screen.getByTestId('last-step').dataset).toMatchObject({ names: 'Аружан Сейтқали', account: 'Аружан' })
      expect(screen.getByTestId('go-test-ribbon')).toBeTruthy()
    },
  )

  it.each(EMPTY_STATES)('… but not when there is nothing left to sign up for: %s', async (state, over) => {
    given(over, { ...NEW, firstName: '', lastName: '' })
    await open()
    expect(words().dataset.state).toBe(state)
    expect(screen.queryByTestId('last-step')).toBeNull()
    expect(screen.queryByTestId('go-have-account')).toBeNull()
    expect(textOf(screen.getByTestId('coupon-sign-out'))).toContain('a@example.test')
  })
})
