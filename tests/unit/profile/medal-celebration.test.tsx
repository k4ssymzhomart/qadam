import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EarnedMedal } from '@/components/profile/medal-celebration'
import type { ShareCardWords } from '@/components/profile/draw-share-card'
import { artSrc, type ArtName } from '@/config/art'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

// One celebration for what is new on this device (P7-S13), never the same medal twice.
vi.mock('@/components/profile/share-card', () => ({
  ShareCardSheet: ({ words, sheet }: { words: ShareCardWords; sheet: { open: boolean } }) => (
    <p data-testid="share-sheet">{`${words.name} ${sheet.open}`}</p>
  ),
}))
const { MedalCelebration, MEDALS_SEEN } = await import('@/components/profile/medal-celebration')

const medal = (key: EarnedMedal['key'], art: ArtName): EarnedMedal => ({ key, art, name: ru.home.medal[key] })
const FIRST = medal('firstStep', 'medal')
const HOURS = medal('hours10', 'medal-check')
const CROWN = medal('hours100', 'crown')
const TEAM = medal('inTeam', 'puzzle')
const words = { name: 'Аружан' } as ShareCardWords
const screenOf = (earned: EarnedMedal[]) => <MedalCelebration earned={earned} words={words} />
const moment = () => screen.queryByTestId<HTMLDialogElement>('medal-celebration')
const nextFrame = () => act(() => new Promise((done) => requestAnimationFrame(done)))
const seen = () => JSON.parse(localStorage.getItem(MEDALS_SEEN) ?? 'null') as unknown
const visit = async (earned: EarnedMedal[]) => {
  const page = renderWithIntl(screenOf(earned))
  await nextFrame()
  return page
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const pictureOf = () => decodeURIComponent(moment()!.querySelector('img')!.src)

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('the celebration of medals', () => {
  it('shows everything that is new in one screen, and remembers it from the moment it opens', async () => {
    await visit([FIRST, HOURS])
    expect(moment()!.open).toBe(true)
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(moment()!.textContent).toContain(`${FIRST.name}, ${HOURS.name}`)
    expect(seen()).toEqual(['firstStep', 'hours10'])
  })

  it('comes once: neither the next visit nor the same page brings it back', async () => {
    const { unmount } = await visit([FIRST])
    press(ru.home.finishAction)
    expect(moment()).toBeNull()
    unmount()
    const { rerender } = await visit([FIRST])
    expect(moment()).toBeNull()
    rerender(inIntl(screenOf([{ ...FIRST }])))
    await nextFrame()
    expect(moment()).toBeNull()
  })

  it('then celebrates only what has come since', async () => {
    localStorage.setItem(MEDALS_SEEN, '["firstStep"]')
    await visit([FIRST, HOURS])
    expect(moment()!.textContent).toContain(HOURS.name)
    expect(moment()!.textContent).not.toContain(FIRST.name)
    expect(seen()).toEqual(['firstStep', 'hours10'])
  })

  it('waits for the next visit when somebody came for a sheet, as from a notification', async () => {
    const sheet = document.body.appendChild(document.createElement('dialog'))
    sheet.setAttribute('open', '')
    const { unmount } = await visit([FIRST])
    expect([moment(), seen()]).toEqual([null, null])
    sheet.remove()
    unmount()
    await visit([FIRST])
    expect(moment()).not.toBeNull()
  })

  it('has nothing to say to somebody without a medal', async () => {
    await visit([])
    expect([moment(), localStorage.length]).toEqual([null, 0])
  })

  it('does not come back for a medal that was taken away and reached again', async () => {
    localStorage.setItem(MEDALS_SEEN, '["firstStep","hours10"]')
    const { unmount } = await visit([FIRST])
    unmount()
    await visit([FIRST, HOURS])
    expect(moment()).toBeNull()
  })

  it.each([[[HOURS, CROWN]], [[CROWN]], [[TEAM]]])(
    'puts no picture on violet that would drown there',
    async (earned) => {
      await visit(earned) // `CelebrationScreen` would throw
      const expected: ArtName = earned.includes(HOURS) ? 'medal-check' : 'medal-star'
      expect(pictureOf()).toContain(artSrc(expected))
    },
  )

  it.each(['1', '"firstStep"', '{"firstStep":true}', '[oops'])(
    'takes %s in the storage for nothing seen',
    async (kept) => {
      localStorage.setItem(MEDALS_SEEN, kept)
      await visit([FIRST])
      expect(moment()).not.toBeNull()
      expect(seen()).toEqual(['firstStep'])
    },
  )
})

describe('a device of several people', () => {
  it('celebrates with the next one too: signing out clears what the one before has seen', async () => {
    const { unmount } = await visit([FIRST])
    expect(moment()).not.toBeNull()
    unmount()
    localStorage.clear() // the page itself is not loaded again
    await visit([FIRST])
    expect(moment()).not.toBeNull()
  })
})

describe('the card is offered here, once', () => {
  it('opens the sheet from the white button', async () => {
    await visit([FIRST])
    expect(screen.queryByTestId('share-sheet')).toBeNull()
    press(ru.home.shareCard)
    expect(moment()).toBeNull()
    expect(screen.getByTestId('share-sheet').textContent).toBe('Аружан true')
  })

  it('Esc and «Продолжить» go on without it', async () => {
    const { unmount } = await visit([FIRST])
    fireEvent(moment()!, new Event('cancel', { cancelable: true }))
    expect([moment(), screen.queryByTestId('share-sheet')]).toEqual([null, null])
    unmount()
    await visit([FIRST, HOURS])
    press(ru.home.finishAction)
    expect([moment(), screen.queryByTestId('share-sheet')]).toEqual([null, null])
  })
})

// Last: what it keeps in memory stays there, as it does in a page
describe('a device that keeps nothing', () => {
  it('works with a blocked storage, once for as long as the page lives', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    const { unmount } = await visit([CROWN])
    expect(moment()).not.toBeNull()
    unmount()
    await visit([CROWN])
    expect(moment()).toBeNull()
  })
})
