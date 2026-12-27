import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScanTarget } from '@/features/attendance/types'
import { AttendanceLink } from '@/features/launch/components/attendance-link'
import { CampaignPicker } from '@/features/launch/components/campaign-picker'
import { PhoneOnly } from '@/features/launch/components/phone-only'
import { ScanTag } from '@/features/launch/components/scan-tag'
import type { ResultScreen } from '@/features/launch/scan-contract'
import type { ScanCampaign } from '@/features/launch/types'
import { inIntl, renderWithIntl } from '../render'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ScanTag: a scan in the list of the shift', () => {
  it.each<[ResultScreen, string]>([
    ['valid', 'Погашен'],
    ['givenByYou', 'Повтор (твой)'],
    ['used', 'Повтор'],
    ['void', 'Аннулирован'],
    ['unknown', 'Не найден'],
    ['registrationQr', 'Не найден'],
    ['closed', 'Приём закрыт'],
    ['slowDown', 'Слишком часто'],
    ['noAccess', 'Нет доступа'],
  ])('%s: «%s», with a sign beside the colour', (result, words) => {
    const { container } = renderWithIntl(<ScanTag screen={result} />)
    expect(container.textContent).toBe(words)
    expect(container.querySelector('svg')).toBeTruthy()
  })

  it('whoever runs the campaign reads about the scanners of others', () => {
    const { container } = renderWithIntl(<ScanTag screen="givenByYou" mine={false} />)
    expect(container.textContent).toBe('Повтор того же сканера')
  })
})

describe('CampaignPicker (P6-S12)', () => {
  const campaign = (over: Partial<ScanCampaign>): ScanCampaign => ({
    id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e3f',
    slug: 'binom',
    title: 'Буфет · BINOM',
    prize: 'x',
    isTest: false,
    startsAt: null,
    endsAt: '2026-12-28T10:30:00.000Z',
    ...over,
  })
  const FAIR = campaign({ id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e40', slug: 'fair', title: 'Ярмарка', isTest: true })
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-28T06:04:31.000Z') }))

  it('one row for each, with the end of the right to scan, or of the redeeming for who has no grant', () => {
    const grants = [{ scope: 'campaign' as const, id: campaign({}).id, expiresAt: '2026-12-28T13:00:00.000Z' }]
    renderWithIntl(<CampaignPicker campaigns={[campaign({}), FAIR]} grants={grants} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Выбери акцию')
    const rows = screen.getAllByRole('link')
    expect(rows.map((row) => row.getAttribute('href'))).toEqual(['/scan?c=binom', '/scan?c=fair'])
    expect(rows[0]!.textContent).toContain('Ты координатор акции «Буфет · BINOM» до 18:00')
    expect(rows[1]!.textContent).toContain('Купоны принимаются до 15:30')
    expect(rows[1]!.textContent).toContain('ТЕСТ')
    expect(rows[0]!.textContent).not.toContain('ТЕСТ')
  })

  it('an end on another day has its date', () => {
    renderWithIntl(<CampaignPicker campaigns={[campaign({ endsAt: '2026-12-29T10:30:00.000Z' })]} grants={[]} />)
    expect(screen.getByRole('link').textContent).toMatch(/до 29 дек\., 15:30/)
  })
})

describe('AttendanceLink (P6-S12)', () => {
  const target = (id: string, title: string): ScanTarget => ({ id, title, timeLabel: '11:00–13:00', location: 'Двор' })

  it('one action: straight to its list', () => {
    renderWithIntl(<AttendanceLink targets={[target('1', 'Субботник')]} />)
    expect(screen.getByRole('link', { name: 'Отметить участников' }).getAttribute('href')).toBe('/scan?initiative=1')
  })

  it('several: the choice in a sheet', () => {
    renderWithIntl(<AttendanceLink targets={[target('1', 'Субботник'), target('2', 'Сбор книг')]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Отметить участников' }))
    expect(screen.getByRole('dialog', { name: 'Выбери акцию' })).toBeTruthy()
    expect(screen.getAllByRole('link').map((row) => row.getAttribute('href'))).toEqual([
      '/scan?initiative=1',
      '/scan?initiative=2',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }))
  })
})

describe('PhoneOnly', () => {
  const both = (
    <PhoneOnly instead={<p>Сканер работает на телефоне</p>}>
      <p>Камера</p>
    </PhoneOnly>
  )
  const media = (matches: boolean) => {
    let changed = () => {}
    const query = {
      matches,
      addEventListener: (_: string, listener: () => void) => (changed = listener),
      removeEventListener: () => {},
    }
    vi.spyOn(window, 'matchMedia').mockImplementation(() => query as unknown as MediaQueryList)
    return (now: boolean) => {
      query.matches = now
      changed()
    }
  }

  it('the page as it comes has both, and CSS shows one', () => {
    const html = renderToString(both)
    expect(html).toContain('Камера')
    expect(html).toContain('Сканер работает на телефоне')
  })

  it('at a desk there is no scanner that could ask for the camera; a window made narrow has one', () => {
    const change = media(true)
    render(inIntl(both))
    expect(screen.queryByText('Камера')).toBeNull()
    expect(screen.getByText('Сканер работает на телефоне')).toBeTruthy()
    act(() => change(false))
    expect(screen.getByText('Камера')).toBeTruthy()
    expect(screen.queryByText('Сканер работает на телефоне')).toBeNull()
  })
})

describe('the switches of the scanner stay on the phone (docs/02 §7.26)', () => {
  const KEY = 'qadam-pref:scan'
  /** A fresh module, as after a reload */
  async function fresh() {
    vi.resetModules()
    const { useScanPrefs, setScanPrefs } = await import('@/features/launch/scan-prefs')
    const seen: unknown[] = []
    const Probe = () => {
      seen.push(useScanPrefs())
      return null
    }
    render(<Probe />)
    return { now: () => seen.at(-1), setScanPrefs }
  }
  afterEach(() => window.localStorage.clear())

  it('silent and with the way back at first; a choice is there after a reload', async () => {
    const first = await fresh()
    expect(first.now()).toEqual({ sound: false, autoReturn: true })
    act(() => first.setScanPrefs({ sound: true }))
    expect(first.now()).toEqual({ sound: true, autoReturn: true })
    expect((await fresh()).now()).toEqual({ sound: true, autoReturn: true })
  })

  it.each(['no json', 'null', '[]', '{"sound":"yes"}'])('%s in the storage changes nothing', async (text) => {
    window.localStorage.setItem(KEY, text)
    expect((await fresh()).now()).toEqual({ sound: false, autoReturn: true })
  })

  it('a phone that keeps nothing still does what was chosen', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    const { now, setScanPrefs } = await fresh()
    expect(now()).toEqual({ sound: false, autoReturn: true })
    act(() => setScanPrefs({ autoReturn: false }))
    expect(now()).toEqual({ sound: false, autoReturn: false })
  })
})
