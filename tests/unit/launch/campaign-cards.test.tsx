import { act, fireEvent, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { StudentPage, StudentRow } from '@/features/admin/types'
import type { FoundCoupon, LiveStats } from '@/features/launch/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { campaign, CAMPAIGN, coordinator, live, scan, SCHOOL } from './admin-samples'

// The cards of /admin/campaigns/[slug] (prompt P6 §6), as the person at the desk uses them. What the database allows is
// tested there; here is what the page offers, asks and says.
type Answer<T = undefined> = ActionResult<T>
const ok: Answer = { ok: true, data: undefined }
const no = (key: string, field?: string) => ({ ok: false, error: { key, field } }) as Answer<never>
const actions = vi.hoisted(() => ({
  setCampaignSwitches: vi.fn(),
  grantCampaignCoordinator: vi.fn(),
  revokeCampaignCoordinator: vi.fn(),
  issueProbeCoupon: vi.fn(),
  findCoupons: vi.fn(),
  voidCoupon: vi.fn(),
  setCampaignMode: vi.fn(),
  resetCampaignTestData: vi.fn(),
}))
vi.mock('@/features/launch/actions', () => actions)
const searchStudents = vi.hoisted(() => vi.fn())
vi.mock('@/features/admin/actions', () => ({ searchStudents }))
const readAgain = vi.hoisted(() => vi.fn())
let stats: LiveStats | null
let stale: boolean
vi.mock('@/features/launch/components/admin/live-campaign', () => ({
  useLive: () => ({ stats, stale }),
  useReadAgain: () => readAgain,
}))
const download = vi.hoisted(() => ({ busy: false, error: null as null | string, start: vi.fn() }))
vi.mock('@/features/export/use-export-download', () => ({ useExportDownload: () => download }))

const { StatusCard } = await import('@/features/launch/components/admin/status-card')
const { StatsCard } = await import('@/features/launch/components/admin/stats-card')
const { CoordinatorsCard } = await import('@/features/launch/components/admin/coordinators-card')
const { ProbeCard } = await import('@/features/launch/components/admin/probe-card')
const { FindCard } = await import('@/features/launch/components/admin/find-card')
const { DangerCard } = await import('@/features/launch/components/admin/danger-card')
const { ExportCard } = await import('@/features/launch/components/admin/export-card')

const t = ru.launch.admin
const show = (card: ReactElement) =>
  renderWithIntl(
    <ToastProvider>
      {card}
      <Toaster />
    </ToastProvider>,
  )
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const settle = () => pass(0)
const press = async (testId: string) => {
  fireEvent.click(screen.getByTestId(testId))
  await settle()
}
/** The questions of this page take no tap in their first moment: see `guarded` of ConfirmSheet. */
const answer = async (testId = 'confirm-sheet-confirm') => {
  await pass(600)
  await press(testId)
}
const gone = async (testId: string) => {
  await pass(1_000) // the way out
  expect(screen.queryByTestId(testId)).toBeNull()
}
const says = async (words: string) => {
  await settle()
  expect(document.body.textContent).toContain(words)
}
const later = <T,>() => {
  let resolve!: (value: T) => void
  return { promise: new Promise<T>((r) => (resolve = r)), resolve: (value: T) => act(async () => resolve(value)) }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  for (const action of Object.values(actions)) action.mockResolvedValue(ok)
  stats = live()
  stale = false
  Object.assign(download, { busy: false, error: null })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('«Статус» (P6-S3)', () => {
  const switches = () =>
    screen
      .queryAllByTestId(/^campaign-switch-(?!sheet)/)
      .map((button) => button.dataset.testid!.replace('campaign-switch-', ''))
  const card = (over: Parameters<typeof campaign>[0] = {}, isAdmin = true) => {
    stats = null // the page as the server made it
    return show(<StatusCard campaign={campaign(over)} isAdmin={isAdmin} />)
  }

  it.each<[string, Parameters<typeof campaign>[0], boolean, string[]]>([
    ['a draft', { status: 'draft', state: 'not_found' }, true, ['start']],
    ['a running one', {}, true, ['pause', 'stop']],
    ['a paused one', { issuancePaused: true, state: 'paused' }, true, ['resume', 'stop']],
    ['a stopped one, for the admin', { status: 'closed', state: 'stopped' }, true, ['reopen']],
    ['a stopped one, for the deputy head, who may not open it again', { status: 'closed' }, false, []],
    ['a running one, for the deputy head', {}, false, ['pause', 'stop']],
  ])('%s', (_, over, isAdmin, offered) => {
    card(over, isAdmin)
    expect(switches()).toEqual(offered)
  })

  it.each([
    ['start', { status: 'draft' }, { status: 'live' }, t.startTitle],
    ['pause', {}, { issuancePaused: true }, t.pauseTitle],
    ['resume', { issuancePaused: true }, { issuancePaused: false }, t.resumeTitle],
    ['stop', {}, { status: 'closed' }, t.stopTitle],
    ['reopen', { status: 'closed' }, { status: 'live' }, t.reopenTitle],
  ] as const)('%s asks first, and only the answer switches', async (name, over, change, question) => {
    card(over)
    await press(`campaign-switch-${name}`)
    expect(screen.getByTestId('campaign-switch-sheet').textContent).toContain(question)
    await press('confirm-sheet-confirm') // the second half of a double tap
    expect(actions.setCampaignSwitches).not.toHaveBeenCalled()
    await answer()
    expect(actions.setCampaignSwitches.mock.calls).toEqual([[{ campaignId: CAMPAIGN, ...change }]])
    await gone('campaign-switch-sheet')
  })

  it('«Отмена» switches nothing', async () => {
    card()
    await press('campaign-switch-stop')
    await answer('confirm-sheet-cancel')
    await gone('campaign-switch-sheet')
    expect(actions.setCampaignSwitches).not.toHaveBeenCalled()
  })

  it('a refusal is said, and the question stays for another try', async () => {
    actions.setCampaignSwitches.mockResolvedValue(no('errors.forbidden'))
    card()
    await press('campaign-switch-pause')
    await answer()
    await says(ru.errors.forbidden)
    expect(screen.getByTestId('campaign-switch-sheet')).toBeTruthy()
  })

  it('the pills follow the poll, before the rest of the page has been read again', () => {
    stats = live({ mode: 'live', state: 'out_of_stock' })
    show(<StatusCard campaign={campaign()} isAdmin />)
    const words = screen.getByTestId('campaign-status').textContent
    for (const word of [t.statusLive, t.modeLive, ru.launch.go.outOfStockTitle]) expect(words).toContain(word)
    expect(words).not.toContain(t.modeTest)
  })

  it('leads to the big screen, to the poster and to the page of the students, each in a tab of its own', () => {
    card()
    const links = within(screen.getByTestId('campaign-status')).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://qadam.example/go/binom',
      '/admin/campaigns/binom/screen',
      '/admin/campaigns/binom/screen?print=1',
    ])
    for (const link of links) expect(link.getAttribute('target')).toBe('_blank')
    expect(links[0]!.textContent).toContain('qadam.example/go/binom')
    expect(links[0]!.textContent).not.toContain('https')
  })

  it('copies the address, and says so when the browser refuses', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    card()
    const copy = () => fireEvent.click(screen.getByRole('button', { name: ru.attendance.copyLink }))
    copy()
    expect(writeText).toHaveBeenCalledWith('https://qadam.example/go/binom')
    await says(ru.ui.copied)
    writeText.mockRejectedValueOnce(new Error('denied'))
    copy()
    await says(ru.errors.generic)
    Reflect.deleteProperty(navigator, 'clipboard')
  })
})

describe('«Живая статистика» (P6-S5)', () => {
  it('counts per minute, a share and seconds, as people read them', () => {
    show(<StatsCard scans={[]} />)
    const words = screen.getByTestId('campaign-live-stats').textContent!
    for (const word of ['68%', '180 / 613', '110 / 10', `${ru.launch.stats.sourceScreen} 100`])
      expect(words).toContain(word)
    expect(words).not.toContain(ru.launch.stats.sourceLink) // nobody came by it
    expect(words).toContain(ru.launch.shift.recentEmpty)
  })

  it('before the first coupon there is no share of zero', () => {
    stats = live({ issued: 0, redeemed: 0, max: null, remaining: null, scan_ms_p50: null, scan_ms_p95: null })
    show(<StatsCard scans={[]} />)
    const words = screen.getByTestId('campaign-live-stats').textContent!
    expect(words).not.toMatch(/NaN|Infinity|null|undefined/)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('no numbers at all: dashes, and the page stands', () => {
    stats = null
    show(<StatsCard scans={[scan(1)]} />)
    expect(screen.getByTestId('campaign-live-stats').textContent).toContain('—')
    expect(screen.getAllByTestId('campaign-scan')).toHaveLength(1)
  })

  it('says that the numbers are old', () => {
    const view = show(<StatsCard scans={[]} />)
    expect(screen.queryByTestId('campaign-stale')).toBeNull()
    view.unmount()
    stale = true
    show(<StatsCard scans={[]} />)
    expect(screen.getByTestId('campaign-stale').textContent).toContain(ru.launch.screen.stale)
  })

  it('five scans, then all: time, result and who scanned', async () => {
    const scans = [
      scan(20, { by: null, isTest: true }),
      scan(19, { result: 'already_used' }),
      scan(18, { result: 'invalid', reason: 'void' }),
      scan(17, { result: 'invalid', reason: 'unknown' as never }),
      scan(16, { result: 'campaign_closed' }),
      ...Array.from({ length: 15 }, (_, i) => scan(15 - i, { result: 'not_authorized' })),
    ]
    show(<StatsCard scans={scans} />)
    const rows = () => screen.getAllByTestId('campaign-scan')
    expect(rows()).toHaveLength(5)
    expect(new Set(rows().map((row) => row.textContent)).size).toBe(5) // five results, five words
    expect(rows()[0]!.textContent).toContain(ru.launch.result.test)
    expect(rows()[0]!.textContent).not.toMatch(/Тимур|null/)
    expect(rows()[1]!.textContent).toContain('Тимур А.')
    fireEvent.click(screen.getByRole('button', { name: ru.ui.showMore }))
    expect(rows()).toHaveLength(20)
    expect(screen.queryByRole('button', { name: ru.ui.showMore })).toBeNull()
  })

  it('a code that the same scanner has read twice is no repeat: its screen was green, and no number counts it', () => {
    const repeat = { result: 'already_used' } as const
    show(<StatsCard scans={[scan(3), scan(2, { ...repeat, selfRepeat: true }), scan(1, repeat)]} />)
    const pills = screen.getAllByTestId('campaign-scan').map((row) => row.querySelector<HTMLElement>('[data-tone]')!)
    const { tagRedeemed, tagSame, tagRepeat } = ru.launch.shift
    expect(pills.map((pill) => pill.textContent)).toEqual([tagRedeemed, tagSame, tagRepeat])
    const [first, own, other] = pills.map((pill) => pill.dataset.tone)
    expect(own).toBe(first)
    expect(other).not.toBe(first)
  })
})

describe('«Координаторы» (P6-S2)', () => {
  const card = (coordinators: ReturnType<typeof coordinator>[]) =>
    show(<CoordinatorsCard campaignId={CAMPAIGN} schoolId={SCHOOL} coordinators={coordinators} />)
  const many = (n: number) => Array.from({ length: n }, (_, i) => coordinator(`c-${i}`))

  it('five and a spare one: the hint goes with the sixth', () => {
    const view = card(many(5))
    expect(screen.getByTestId('campaign-coordinators-hint').textContent).toBe(t.coordHint)
    view.unmount()
    card(many(6))
    expect(screen.queryByTestId('campaign-coordinators-hint')).toBeNull()
    expect(screen.getAllByTestId('campaign-coordinator')).toHaveLength(6)
  })

  it('says when somebody scanned last and how many coupons that were, and who has not begun', () => {
    card([coordinator('timur'), coordinator('dana', { name: 'Дана К.', grade: null })])
    const [timur, dana] = screen.getAllByTestId('campaign-coordinator').map((row) => row.textContent)
    expect(timur).toContain('Тимур А. · 10 класс')
    expect(timur).toContain('11:03')
    expect(timur).toContain('погашено: 41')
    expect(dana).toContain(ru.launch.shift.recentEmpty)
    expect(dana).not.toContain('null')
  })

  it('somebody who has left the school has no name, and can still be taken off', () => {
    card([coordinator('gone', { name: null, grade: null })])
    expect(screen.getByTestId('campaign-coordinator').textContent).toContain(ru.teacher.school.notOurs)
    expect(screen.getByTestId('campaign-revoke').getAttribute('aria-label')).toContain(ru.teacher.school.notOurs)
    fireEvent.click(screen.getByTestId('campaign-revoke'))
    expect(document.body.textContent).toContain(ru.teacher.school.revokeGrantTitle)
  })

  it('«Продлить» only where the campaign now ends later than the grant', async () => {
    card([coordinator('timur'), coordinator('dana', { endsEarly: true })])
    const [timur, dana] = screen.getAllByTestId('campaign-coordinator')
    expect(within(timur!).queryByTestId('campaign-extend')).toBeNull()
    fireEvent.click(within(dana!).getByTestId('campaign-extend'))
    await settle()
    expect(actions.grantCampaignCoordinator.mock.calls).toEqual([[{ campaignId: CAMPAIGN, userId: 'dana' }]])
  })

  it('«Отозвать» asks first', async () => {
    card([coordinator('timur')])
    await press('campaign-revoke')
    expect(document.body.textContent).toContain('Отозвать статус: Тимур А.?')
    expect(actions.revokeCampaignCoordinator).not.toHaveBeenCalled()
    await answer()
    expect(actions.revokeCampaignCoordinator.mock.calls).toEqual([[{ grantId: 'grant-timur' }]])
  })

  describe('the search for another one', () => {
    const student = (id: string, over: Partial<StudentRow> = {}): StudentRow => ({
      id,
      name: `Омарова ${id}`,
      displayName: `${id} О.`,
      preset: null,
      grade: 9,
      joined: '12 дек.',
      via: 'teacher' as StudentRow['via'],
      declined: null,
      consent: null,
      ...over,
    })
    const found = (...rows: StudentRow[]): Answer<StudentPage> => ({ ok: true, data: { rows, more: false } })
    const box = () => screen.getByTestId('campaign-student-search')
    const ask = async (query: string) => {
      fireEvent.change(box(), { target: { value: query } })
      fireEvent.submit(box().closest('form')!)
      await settle()
    }
    const rows = () => screen.queryAllByTestId('campaign-student')

    it('asks for the students of this school, and offers only those who are confirmed and are none yet', async () => {
      searchStudents.mockResolvedValue(
        found(
          student('dana'),
          student('timur'),
          student('new', { via: null }),
          student('no', { via: null, declined: '1 дек.' }),
        ),
      )
      card([coordinator('timur')])
      await press('campaign-add-coordinator')
      await ask('Омарова')
      expect(searchStudents).toHaveBeenCalledWith({ query: 'Омарова', offset: 0, schoolId: SCHOOL })
      const [dana, timur, fresh, declined] = rows()
      expect(timur!.textContent).toContain(t.alreadyCoord)
      expect(fresh!.textContent).toContain(ru.teacher.school.waitingTag)
      expect(declined!.textContent).toContain('1 дек.')
      expect(screen.getAllByTestId('campaign-grant')).toHaveLength(1)
      fireEvent.click(within(dana!).getByTestId('campaign-grant'))
      await settle()
      expect(actions.grantCampaignCoordinator.mock.calls).toEqual([[{ campaignId: CAMPAIGN, userId: 'dana' }]])
      await says(ru.teacher.school.granted)
      expect((screen.getByTestId('campaign-coordinator-sheet') as HTMLDialogElement).open).toBe(true) // for the next one
    })

    it('nobody found', async () => {
      searchStudents.mockResolvedValue(found())
      card([])
      await press('campaign-add-coordinator')
      await ask('Никто')
      expect(screen.getByTestId('campaign-coordinator-sheet').textContent).toContain(ru.teacher.school.nobodyFound)
    })

    it('a slow answer to an older question is not shown', async () => {
      const [older, newer] = [later<Answer<StudentPage>>(), later<Answer<StudentPage>>()]
      searchStudents.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
      card([])
      await press('campaign-add-coordinator')
      await ask('Дана')
      await ask('Тимур')
      await newer.resolve(found(student('timur')))
      await older.resolve(found(student('dana')))
      expect(rows().map((row) => row.dataset.id)).toEqual(['timur'])
    })
  })
})

describe('«Проверка перед стартом» (P6-S4)', () => {
  const probe = { svg: '<svg data-probe=""></svg>', shortCode: 'K7MP-42QX' }
  const create = () => screen.getByTestId('campaign-probe-create') as HTMLButtonElement

  it('a draft gives no coupons yet, and says so', () => {
    stats = live({ status: 'draft' })
    show(<ProbeCard campaign={{ id: CAMPAIGN, status: 'draft' }} gone={false} />)
    expect(create().disabled).toBe(true)
    expect(screen.getByTestId('campaign-probe').textContent).toContain(t.probeDraft)
  })

  it('shows the QR with its code; after the test data has been deleted it is gone', async () => {
    actions.issueProbeCoupon.mockResolvedValue({ ok: true, data: probe })
    const card = (isGone: boolean) => (
      <ToastProvider>
        <ProbeCard campaign={{ id: CAMPAIGN, status: 'live' }} gone={isGone} />
        <Toaster />
      </ToastProvider>
    )
    const view = renderWithIntl(card(false))
    expect(screen.queryByTestId('campaign-probe-qr')).toBeNull()
    await press('campaign-probe-create')
    expect(actions.issueProbeCoupon).toHaveBeenCalledWith({ campaignId: CAMPAIGN })
    const qr = screen.getByTestId('campaign-probe-qr')
    expect(qr.querySelector('[data-probe]')).toBeTruthy()
    for (const words of ['K7MP-42QX', t.probeNote])
      expect(screen.getByTestId('campaign-probe').textContent).toContain(words)
    view.rerender(inIntl(card(true)))
    expect(screen.queryByTestId('campaign-probe-qr')).toBeNull()
  })

  it('no coupons left: said in words', async () => {
    actions.issueProbeCoupon.mockResolvedValue(no('launch.errors.outOfStock'))
    show(<ProbeCard campaign={{ id: CAMPAIGN, status: 'live' }} gone={false} />)
    await press('campaign-probe-create')
    expect(screen.getByRole('alert').textContent!.length).toBeGreaterThan(10)
    expect(screen.queryByTestId('campaign-probe-qr')).toBeNull()
  })
})

describe('«Найти купон» (P6-S5)', () => {
  const coupon = (id: string, over: Partial<FoundCoupon> = {}): FoundCoupon => ({
    id,
    holder: 'Айгерим К.',
    grade: '9 класс',
    shortCode: '7K2F-9QX3',
    status: 'active',
    isTest: false,
    issuedAt: '28 дек., 11:02',
    redeemedAt: null,
    redeemedBy: null,
    ...over,
  })
  const found = (...rows: FoundCoupon[]): Answer<FoundCoupon[]> => ({ ok: true, data: rows })
  const box = () => screen.getByTestId('campaign-find-input')
  const ask = async (query: string) => {
    fireEvent.change(box(), { target: { value: query } })
    fireEvent.submit(box().closest('form')!)
    await settle()
  }
  const rows = () => screen.queryAllByTestId('campaign-find-row')
  const card = (isAdmin = true) => show(<FindCard campaignId={CAMPAIGN} isAdmin={isAdmin} />)

  it('what one can look for stands under the field, which is too narrow for it on a phone', async () => {
    const words = () => screen.getByTestId('campaign-find').textContent
    card()
    expect(box().getAttribute('placeholder')).toBeNull()
    expect(words()).toContain(t.findHint)
    await ask(' Ай ') // two letters are too few, and nothing is asked
    expect(words()).toContain(t.findShort)
    expect(words()).not.toContain(t.findHint)
    expect(actions.findCoupons).not.toHaveBeenCalled()
    await ask('')
    expect(words()).not.toContain(t.findShort)
    expect(words()).toContain(t.findHint)
    actions.findCoupons.mockResolvedValue(found(coupon('1')))
    await ask('Айгерим')
    expect(words()).not.toContain(t.findHint)
  })

  it('a first name and an initial, the grade, the code and what has happened to it', async () => {
    actions.findCoupons.mockResolvedValue(
      found(
        coupon('1', { status: 'redeemed', redeemedAt: '28 дек., 11:20', redeemedBy: 'Тимур А.' }),
        coupon('2', { holder: null, grade: null, isTest: true }),
      ),
    )
    card()
    await ask('Айгерим')
    expect(actions.findCoupons).toHaveBeenCalledWith({ campaignId: CAMPAIGN, query: 'Айгерим' })
    const [first, second] = rows().map((row) => row.textContent)
    for (const word of [
      'Айгерим К.',
      '9 класс',
      '7K2F-9QX3',
      '11:02',
      '11:20',
      'Тимур А.',
      ru.launch.shift.tagRedeemed,
    ])
      expect(first).toContain(word)
    expect(second).not.toMatch(/null|undefined/)
    expect(second).toContain(ru.launch.result.test)
    // a redeemed coupon cannot be taken back
    expect(within(rows()[0]!).queryAllByRole('button')).toHaveLength(0)
  })

  it('nothing found, and too much found', async () => {
    actions.findCoupons.mockResolvedValue(found())
    card()
    await ask('Никто')
    expect(screen.getByTestId('campaign-find').textContent).toContain(ru.ui.nothingFound)
    actions.findCoupons.mockResolvedValue(found(...Array.from({ length: 20 }, (_, i) => coupon(String(i)))))
    await ask('Ай ')
    await ask('Айг')
    expect(rows()).toHaveLength(20)
    expect(screen.getByTestId('campaign-find').textContent).toContain(t.findLimit.replace('{n}', '20'))
  })

  it('an answer to an older question is not shown, and Enter repeats one that failed', async () => {
    const [older, newer] = [later<Answer<FoundCoupon[]>>(), later<Answer<FoundCoupon[]>>()]
    actions.findCoupons.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
    card()
    await ask('Айг')
    await ask('Дана')
    await newer.resolve(found(coupon('dana')))
    await older.resolve(found(coupon('aigerim')))
    expect(rows().map((row) => row.dataset.id)).toEqual(['dana'])

    actions.findCoupons.mockClear().mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await ask('Тимур')
    await says(ru.errors.generic)
    actions.findCoupons.mockResolvedValue(found(coupon('timur')))
    await ask('Тимур')
    expect(actions.findCoupons).toHaveBeenCalledTimes(2)
    expect(rows().map((row) => row.dataset.id)).toEqual(['timur'])
    await ask('Тимур')
    expect(actions.findCoupons).toHaveBeenCalledTimes(2) // it is there
  })

  const voidOf = async (reason: string) => {
    await press('campaign-void')
    fireEvent.change(screen.getByTestId('campaign-void-reason'), { target: { value: reason } })
    await press('campaign-void-confirm')
  }

  it('a void needs a reason; then the row says so, and only the admin can take it back', async () => {
    actions.findCoupons.mockResolvedValue(found(coupon('1')))
    card()
    await ask('Айгерим')
    await voidOf(' ab ')
    expect(actions.voidCoupon).not.toHaveBeenCalled()
    expect(screen.getByTestId('campaign-void-reason').getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(screen.getByTestId('campaign-void-reason'), { target: { value: 'Дубликат аккаунта' } })
    expect(screen.getByTestId('campaign-void-reason').getAttribute('aria-invalid')).not.toBe('true')
    await press('campaign-void-confirm')
    expect(actions.voidCoupon.mock.calls).toEqual([[{ couponId: '1', reason: 'Дубликат аккаунта', reinstate: false }]])
    expect(rows()[0]!.textContent).toContain(ru.launch.shift.tagVoid)
    await press('campaign-reinstate')
    expect(actions.voidCoupon).toHaveBeenLastCalledWith({ couponId: '1', reinstate: true })
    expect(rows()[0]!.textContent).toContain(ru.launch.coupon.active)
  })

  it('the deputy head voids, but takes nothing back', async () => {
    actions.findCoupons.mockResolvedValue(found(coupon('1', { status: 'void' }), coupon('2')))
    card(false)
    await ask('Айгерим')
    expect(screen.queryByTestId('campaign-reinstate')).toBeNull()
    expect(screen.getAllByTestId('campaign-void')).toHaveLength(1)
  })

  it('redeemed a moment ago: the refusal is said, and the row tells the truth', async () => {
    actions.findCoupons.mockResolvedValueOnce(found(coupon('1')))
    actions.voidCoupon.mockResolvedValue(no('errors.stale'))
    card()
    await ask('Айгерим')
    actions.findCoupons.mockResolvedValueOnce(found(coupon('1', { status: 'redeemed' })))
    await voidOf('Потерян телефон')
    expect(rows()[0]!.textContent).toContain(ru.launch.shift.tagRedeemed)
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.queryByTestId('campaign-void')).toBeNull()
  })

  it('a refusal of the reason stays at the field', async () => {
    actions.findCoupons.mockResolvedValue(found(coupon('1')))
    actions.voidCoupon.mockResolvedValue(no('errors.reason_required', 'reason'))
    card()
    await ask('Айгерим')
    await voidOf('Причина')
    expect(screen.getByTestId('campaign-void-reason').getAttribute('aria-invalid')).toBe('true')
    expect(actions.findCoupons).toHaveBeenCalledTimes(1)
  })
})

describe('«Опасная зона» (P6-S4)', () => {
  const card = (mode: 'test' | 'live' = 'test') =>
    show(<DangerCard campaign={{ id: CAMPAIGN, mode }} testData={{ coupons: 14, scans: 37 }} />)

  it('both questions say how much goes, and read it again when they open', async () => {
    card()
    await press('campaign-reset')
    expect(screen.getByTestId('campaign-reset-sheet').textContent).toMatch(/14.*37/)
    expect(readAgain).toHaveBeenCalledTimes(1)
    actions.resetCampaignTestData.mockResolvedValue({ ok: true, data: { coupons: 14, scans: 37 } })
    await press('confirm-sheet-confirm') // the second half of a double tap
    expect(actions.resetCampaignTestData).not.toHaveBeenCalled()
    await answer()
    expect(actions.resetCampaignTestData.mock.calls).toEqual([[{ campaignId: CAMPAIGN }]])
    await gone('campaign-reset-sheet')
    await says('14')
  })

  it('live: asked, done, and said what was deleted', async () => {
    actions.setCampaignMode.mockResolvedValue({ ok: true, data: { changed: true, coupons: 14, scans: 37 } })
    card()
    await press('campaign-go-live')
    expect(screen.getByTestId('campaign-live-sheet').textContent).toMatch(/14.*37/)
    await answer()
    expect(actions.setCampaignMode.mock.calls).toEqual([[{ campaignId: CAMPAIGN, mode: 'live' }]])
    await gone('campaign-live-sheet')
    await says('37')
  })

  it('somebody else was first: no message about data that nobody deleted now', async () => {
    actions.setCampaignMode.mockResolvedValue({ ok: true, data: { changed: false, coupons: 0, scans: 0 } })
    card()
    await press('campaign-go-live')
    await answer()
    await gone('campaign-live-sheet')
    expect(
      screen
        .queryAllByRole('status')
        .map((one) => one.textContent)
        .join(''),
    ).toBe('')
  })

  it('there is no way back to the test mode', () => {
    card('live')
    expect(screen.queryByTestId('campaign-go-live')).toBeNull()
    expect(screen.getByTestId('campaign-reset')).toBeTruthy()
  })
})

describe('«Экспорт» (P6-S5)', () => {
  it('the table comes from the server, and a second tap waits', async () => {
    const view = show(<ExportCard slug="binom" alone={false} />)
    await press('campaign-export-csv')
    expect(download.start.mock.calls).toEqual([['/api/export/campaigns/binom?format=csv']])
    view.unmount()
    download.busy = true
    show(<ExportCard slug="binom" alone={false} />)
    const button = screen.getByTestId('campaign-export-csv')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.textContent).toBe(ru.export.preparing)
  })

  it('the numbers are those on the page, with their time in the name of the file', async () => {
    const made: Blob[] = []
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: (blob: Blob) => (made.push(blob), 'blob:x'), revokeObjectURL: () => {} }),
    )
    const names: string[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download)
    })
    show(<ExportCard slug="binom" alone />)
    await press('campaign-export-json')
    expect(names).toEqual(['campaign-binom-stats-1104.json'])
    vi.useRealTimers()
    expect(JSON.parse(await made[0]!.text())).toEqual(stats)
    click.mockRestore()
  })

  it('without numbers there is nothing to give', () => {
    stats = null
    show(<ExportCard slug="binom" alone />)
    expect((screen.getByTestId('campaign-export-json') as HTMLButtonElement).disabled).toBe(true)
  })
})
