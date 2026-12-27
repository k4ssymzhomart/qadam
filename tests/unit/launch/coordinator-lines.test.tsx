import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScanCampaign } from '@/features/launch/types'
import type { Viewer } from '@/lib/auth/viewer'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { schoolAdmin, viewerWith } from '../export/people'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// P6-S12: «Сканер» on /me says for which launch a student scans, and how long.
const fake = vi.hoisted(() => ({ campaigns: vi.fn(), locale: 'ru' as 'ru' | 'kk' }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) =>
    createTranslator({
      locale: fake.locale,
      messages: fake.locale === 'kk' ? (kk as unknown as typeof ru) : ru,
      namespace,
    }),
}))
vi.mock('@/features/launch/queries', () => ({ getScanCampaigns: fake.campaigns }))
const { coordinatorLines } = await import('@/features/launch/components/coordinator-lines')

const launch: ScanCampaign = {
  id: 'campaign-1',
  slug: 'binom',
  title: 'Запуск BINOM',
  prize: 'Выпечка + сок',
  isTest: false,
  startsAt: '2026-12-28T06:00:00.000Z',
  endsAt: '2026-12-28T12:30:00.000Z',
}
const scanner = (...liveGrants: Viewer['liveGrants']) => viewerWith({ isStudentMember: true, liveGrants })
const lines = async (viewer: Viewer, locale: 'ru' | 'kk' = 'ru') => {
  fake.locale = locale
  const { container } = renderWithIntl(<>{await coordinatorLines(viewer, locale)}</>)
  return [...container.querySelectorAll('span')].map(textOf)
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-28T07:00:00.000Z'), toFake: ['Date'] })
  fake.campaigns.mockResolvedValue([launch])
  return () => vi.useRealTimers()
})

describe('the line under «Сканер»', () => {
  it('says the campaign and until when the right lasts: today only the time, otherwise the date too', async () => {
    const until = (expiresAt: string | null) => scanner({ scope: 'campaign', id: launch.id, expiresAt })
    expect(await lines(until('2026-12-28T11:00:00.000Z'))).toEqual(['Ты координатор акции «Запуск BINOM» до 16:00'])
    expect(await lines(until('2026-12-29T11:00:00.000Z'))).toEqual([
      'Ты координатор акции «Запуск BINOM» до 29 дек., 16:00',
    ])
    // a right without an end of its own ends with the campaign
    expect(await lines(until(null))).toEqual(['Ты координатор акции «Запуск BINOM» до 17:30'])
    expect((await lines(until(null), 'kk'))[0]).toContain('17:30')
  })

  it('has one for each launch, and none for a campaign whose end is not set', async () => {
    const fair = { ...launch, id: 'campaign-2', title: 'Ярмарка' }
    fake.campaigns.mockResolvedValue([launch, fair, { ...launch, id: 'campaign-3', endsAt: null }])
    const all = ['campaign-1', 'campaign-2', 'campaign-3'].map((id) => ({
      scope: 'campaign' as const,
      id,
      expiresAt: null,
    }))
    expect(await lines(scanner(...all))).toEqual([
      'Ты координатор акции «Запуск BINOM» до 17:30',
      'Ты координатор акции «Ярмарка» до 17:30',
    ])
  })

  it('is absent where no launch runs: the row then has one line as before', async () => {
    fake.campaigns.mockResolvedValue([])
    const attendance = scanner({ scope: 'initiative', id: 'action-1', expiresAt: null })
    for (const viewer of [attendance, schoolAdmin]) expect(await coordinatorLines(viewer, 'ru')).toBeUndefined()
  })
})
