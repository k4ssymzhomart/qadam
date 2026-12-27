import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShareCardWords, ShareFormat } from '@/components/profile/draw-share-card'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// «Поделиться карточкой» (P7-S14): two formats, the school only when asked, the system's sheet where files can be shared,
// a file everywhere else, and one event with no more than format and way [G3, N9].
const { drawShareCard, save, trackClientEvent } = vi.hoisted(() => ({
  drawShareCard: vi.fn<(words: ShareCardWords, format: ShareFormat) => Promise<Blob>>(),
  save: vi.fn<(file: Blob, name: string) => void>(),
  trackClientEvent: vi.fn<(name: string, props: unknown, standalone: boolean) => Promise<void>>(),
}))
vi.mock('@/components/profile/draw-share-card', () => ({
  drawShareCard,
  PIXELS: { story: { width: 1080, height: 1920 }, post: { width: 1080, height: 1080 } },
}))
vi.mock('@/features/export/download', () => ({ save }))
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent }))
const { ShareCard } = await import('@/components/profile/share-card')

const t = ru.home.share
const words: ShareCardWords = {
  name: 'Аружан',
  school: 'Школа BINOM',
  term: 'Осень 2026',
  headline: '24 часа волонтёрства.',
  numbers: [
    { label: 'Часы', value: '24' },
    { label: 'Акции', value: '9' },
    { label: 'Работы', value: '3' },
    { label: 'Грамоты', value: '2' },
  ],
}
const by = (id: string) => screen.getByTestId(id)
const gone = (id: string) => screen.queryByTestId(id) === null
const settle = () => act(async () => {})
const press = async (id: string) => {
  fireEvent.click(by(id))
  await settle()
}
const picture = () => by('share-preview').querySelector('img')
const opened = async (own: Partial<ShareCardWords> = {}) => {
  renderWithIntl(
    <ToastProvider>
      <ShareCard words={{ ...words, ...own }} />
      <Toaster />
    </ToastProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: ru.home.shareCard }))
  await settle()
}
/** What each drawing has been asked for */
const drawn = () => drawShareCard.mock.calls.map(([card, format]) => [format, card.school])
const share = vi.fn<(data: ShareData) => Promise<void>>()
const phone = (can: boolean) => {
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => can })
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })
}

let urls = 0
beforeEach(() => {
  vi.clearAllMocks()
  drawShareCard.mockImplementation(async (_, format) => new Blob([format], { type: 'image/png' }))
  trackClientEvent.mockResolvedValue()
  share.mockResolvedValue()
  urls = 0
  Object.assign(URL, { createObjectURL: vi.fn(() => `blob:${++urls}`), revokeObjectURL: vi.fn() })
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'canShare')
  Reflect.deleteProperty(navigator, 'share')
  vi.useRealTimers()
})

describe('the card in its sheet', () => {
  it('draws nothing before somebody opens it', async () => {
    renderWithIntl(<ShareCard words={words} />)
    await settle()
    expect(drawShareCard).not.toHaveBeenCalled()
    expect(gone('share-sheet')).toBe(true)
  })

  it('opens with the story, without the school, and shows the very picture', async () => {
    await opened()
    expect(drawn()).toEqual([['story', null]])
    expect(screen.getByRole<HTMLInputElement>('radio', { name: t.story }).checked).toBe(true)
    expect(by('share-school').getAttribute('aria-checked')).toBe('false')
    expect(picture()?.src).toBe('blob:1')
    expect(picture()?.alt).toBe(
      `${t.preview}: Аружан Осень 2026 24 часа волонтёрства. Часы 24 Акции 9 Работы 3 Грамоты 2`,
    )
    expect(screen.getByText(t.note)).toBeDefined()
  })

  it('puts the school on it only after «Показать школу», and takes it off again', async () => {
    await opened()
    await press('share-school')
    expect(picture()?.alt).toContain('Школа BINOM')
    await press('share-school')
    expect(picture()?.alt).not.toContain('Школа BINOM')
    expect(drawn()).toEqual([
      ['story', null],
      ['story', 'Школа BINOM'],
      ['story', null],
    ])
  })

  it('has no switch for a student without a school', async () => {
    await opened({ school: null })
    expect(gone('share-school')).toBe(true)
  })

  it.each([
    ['where files can be shared', true, ['share-send', 'share-download']],
    ['where they cannot', false, ['share-send']],
    ['when the picture did not work', null, ['share-retry']],
  ])('closes with a button too, for a phone has no Esc: %s', async (_, can, actions) => {
    phone(can !== false)
    if (can === null) drawShareCard.mockRejectedValue(new Error('share card: no canvas'))
    await opened()
    const footer = by('share-close').parentElement!
    // One ink action, and only the way out is a ghost (docs/02 §1.2)
    expect([...footer.querySelectorAll('button')].map((one) => [one.dataset.testid, one.dataset.variant])).toEqual([
      ...actions.map((id, i) => [id, i === 0 ? 'ink' : 'soft']),
      ['share-close', 'ghost'],
    ])
    expect(by('share-close').textContent).toBe(ru.ui.close)
    await press('share-close')
    await waitFor(() => expect(gone('share-sheet')).toBe(true))
    expect([save.mock.calls.length, share.mock.calls.length]).toEqual([0, 0])
  })

  it('lets go of every picture it no longer shows', async () => {
    await opened()
    await press('share-post')
    await press('share-school')
    expect(vi.mocked(URL.revokeObjectURL).mock.calls.flat()).toEqual(['blob:1', 'blob:2'])
  })
})

describe('«Скачать»', () => {
  it('saves the file where nothing can be shared, says so, and counts it', async () => {
    await opened()
    expect(by('share-send').textContent).toBe(t.download)
    expect(gone('share-download')).toBe(true)
    await press('share-post')
    await press('share-send')
    expect(save).toHaveBeenCalledTimes(1)
    const [file, name] = save.mock.calls[0]!
    expect([await file.text(), file.type, name]).toEqual(['post', 'image/png', 'qadam-post.png'])
    expect(screen.getByText(t.done)).toBeDefined()
    expect(trackClientEvent.mock.calls).toEqual([
      ['share_card_created', { format: 'post', channel: 'download' }, false],
    ])
  })

  it('is not bothered by an event that gets lost', async () => {
    trackClientEvent.mockRejectedValue(new Error('offline'))
    await opened()
    await press('share-send')
    expect(screen.getByText(t.done)).toBeDefined()
  })

  it('never saves a picture that shows something else than the switches say', async () => {
    let finish: (picture: Blob) => void = () => {}
    await opened()
    drawShareCard.mockReturnValueOnce(new Promise((done) => (finish = done)))
    await press('share-school')
    await press('share-school') // on and off again, quicker than the drawing
    expect(by('share-preview').dataset.ready).toBe('true')
    await act(async () => finish(new Blob(['with the school'])))
    await press('share-send')
    expect(await save.mock.calls[0]![0].text()).toBe('story')
  })

  it('waits for the drawing, and says so only when it takes long', async () => {
    vi.useFakeTimers()
    let finish: (picture: Blob) => void = () => {}
    drawShareCard.mockReturnValue(new Promise((done) => (finish = done)))
    await opened()
    expect(by('share-preview').dataset.ready).toBe('false')
    expect(by('share-send').getAttribute('aria-busy')).toBeNull()
    await press('share-send')
    await act(() => vi.advanceTimersByTimeAsync(350))
    expect(by('share-send').getAttribute('aria-busy')).toBe('true')
    await press('share-send')
    expect(save).not.toHaveBeenCalled()
    await act(async () => finish(new Blob(['late'])))
    expect(by('share-send').getAttribute('aria-busy')).toBeNull()
    await press('share-send')
    expect(save).toHaveBeenCalledTimes(1)
  })
})

describe('«Поделиться»', () => {
  beforeEach(() => phone(true))

  it('hands the file alone to the sheet of the system: no address, no words', async () => {
    await opened()
    expect(by('share-send').textContent).toBe(t.send)
    await press('share-send')
    expect(share).toHaveBeenCalledTimes(1)
    const [data] = share.mock.calls[0]!
    expect(Object.keys(data)).toEqual(['files'])
    expect(data.files!.map((file) => [file.name, file.type])).toEqual([['qadam-story.png', 'image/png']])
    expect(trackClientEvent.mock.calls).toEqual([
      ['share_card_created', { format: 'story', channel: 'native_share' }, false],
    ])
    expect(save).not.toHaveBeenCalled()
  })

  it('takes a closed sheet for an answer', async () => {
    share.mockRejectedValue(new DOMException('closed', 'AbortError'))
    await opened()
    await press('share-send')
    expect([save.mock.calls.length, trackClientEvent.mock.calls.length]).toEqual([0, 0])
    expect(screen.queryByText(t.done)).toBeNull()
    await press('share-send') // and can be opened again
    expect(share).toHaveBeenCalledTimes(2)
  })

  it('saves the picture when the system refuses', async () => {
    share.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
    await opened()
    await press('share-send')
    expect(save).toHaveBeenCalledTimes(1)
    expect(trackClientEvent.mock.calls.map(([, props]) => props)).toEqual([{ format: 'story', channel: 'download' }])
    expect(screen.getByText(t.done)).toBeDefined()
  })

  it('opens the sheet once for two taps', async () => {
    share.mockReturnValue(new Promise(() => {}))
    await opened()
    await press('share-send')
    await press('share-send')
    expect(share).toHaveBeenCalledTimes(1)
  })

  it('leaves «Скачать» beside it', async () => {
    await opened()
    await press('share-download')
    expect([save.mock.calls.length, share.mock.calls.length]).toEqual([1, 0])
  })

  it('asks the browser about a file, not only whether it can share at all', async () => {
    phone(false)
    await opened()
    expect(by('share-send').textContent).toBe(t.download)
  })
})

describe('a picture that did not work', () => {
  it('says so and tries again', async () => {
    phone(true)
    drawShareCard.mockRejectedValueOnce(new Error('share card: no canvas'))
    await opened()
    expect(screen.getByText(t.failed).closest('[role="alert"]')).not.toBeNull()
    expect([gone('share-send'), gone('share-download'), picture()]).toEqual([true, true, null])
    await press('share-retry')
    expect(picture()?.src).toBe('blob:1')
    expect(screen.queryByText(t.failed)).toBeNull()
  })
})
