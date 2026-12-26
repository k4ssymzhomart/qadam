import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepReviewer, readReviewer, type DraftValues } from '@/features/works/draft-copy'
import {
  AUTOSAVE_MS,
  BLUR_MS,
  createDraftSaver,
  PATIENCE_MS,
  RETRY_MS,
  ROUNDS,
  waitingFields,
  type SaveDraft,
} from '@/features/works/draft-saver'
import type { WorkLink } from '@/features/works/types'
import type { ActionResult } from '@/lib/errors'

const me = '20000000-0000-4000-a000-000000000001'
const id = '50000000-0000-4000-a000-000000000001'
const hackathon = '40000000-0000-4000-a000-000000000001'
const empty: DraftValues = {
  type: null,
  title: '',
  description: '',
  subject: '',
  tags: [],
  links: [],
  visibility: 'school',
  authorDisplay: 'pseudonym',
}
const typed = { type: 'research', title: 'Вода в Есиле', description: 'Цель' } as const
const water: DraftValues = { ...empty, ...typed }
const link = (name: string): WorkLink => ({ url: `https://youtu.be/${name}`, label: 'youtu.be', kind: 'video' })

type Answer = Awaited<ReturnType<SaveDraft>>
/** Every save waits until the test answers it. */
let calls: { input: Parameters<SaveDraft>[0]; answer: (answer: Answer) => Promise<void>; lose: () => Promise<void> }[]
const save: SaveDraft = (input) =>
  new Promise((resolve, reject) => {
    calls.push({
      input,
      answer: async (answer) => {
        resolve(answer)
        await vi.advanceTimersByTimeAsync(0)
      },
      lose: async () => {
        reject(new TypeError('Failed to fetch'))
        await vi.advanceTimersByTimeAsync(0)
      },
    })
  })
const ok = (version: string): Answer => ({ ok: true, data: { id, version } })
/** Somebody else has saved meanwhile */
const newer = (version: string, values: Partial<DraftValues>): Answer => ({
  ok: true,
  data: { id, version, newer: { ...water, ...values } },
})
const no = (key: string, field?: string): Answer => ({ ok: false, error: { key, field } })
/** Without the version: the last tests look at it */
const inputs = () =>
  calls.map(({ input }) => Object.fromEntries(Object.entries(input).filter(([key]) => key !== 'version')))
const versions = () => calls.map(({ input }) => input.version)
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const copy = (key: string) => JSON.parse(localStorage.getItem(`qadam:work:${me}:${key}`) ?? 'null')

const nothing = { viewerId: me, id: null, version: null, values: empty, hackathonId: null }
const open = (start: Partial<Parameters<typeof createDraftSaver>[0]> = {}) => {
  const saver = createDraftSaver({ ...nothing, ...start }, save)
  saver.open()
  return saver
}
/** A draft that is in the database already */
const draft = (values = water, version = '0') => open({ id, version, values })
/** Typed into that draft on this device, and not saved */
const left = (values: Partial<DraftValues>) =>
  createDraftSaver({ ...nothing, id, version: '0', values: water }, save).change(values)

beforeEach(() => {
  calls = []
  localStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('a new work', () => {
  it('is no draft before «Далее», but the device keeps the text', async () => {
    const saver = open()
    saver.change({ type: 'research' })
    expect(saver.getSnapshot().dirty).toBe(false) // nobody has to be asked about a type
    saver.change(typed)
    saver.soon()
    await wait(60_000)
    expect(calls).toEqual([])
    expect(saver.getSnapshot()).toMatchObject({ id: null, dirty: true, save: 'idle' })
    saver.close()
    expect(calls).toEqual([])

    expect(open().getSnapshot()).toMatchObject({ values: water, dirty: true })
  })

  it('becomes one draft, however often «Далее» is pressed', async () => {
    const saver = open()
    saver.change(typed)
    const answers = [saver.flush(), saver.flush()]
    await wait(0)
    expect(inputs()).toEqual([{ ...water, hackathonId: null }])
    expect(saver.getSnapshot().save).toBe('saving')

    await calls[0]!.answer(ok('1'))
    expect(await Promise.all(answers)).toEqual([id, id])
    expect(calls).toHaveLength(1)
    expect(saver.getSnapshot()).toMatchObject({ id, dirty: false, save: 'saved' })
    expect(localStorage).toHaveLength(0)
  })

  it('belongs to its hackathon and does not meet the text of another new work', async () => {
    open().change({ title: 'Другая работа' })
    const saver = open({ values: { ...empty, type: 'project' }, hackathonId: hackathon })
    expect(saver.getSnapshot().values.title).toBe('')
    saver.change({ title: 'Умная теплица' })
    void saver.flush()
    await wait(0)
    expect(inputs()).toMatchObject([{ title: 'Умная теплица', hackathonId: hackathon }])
    expect(copy(`new:${hackathon}`).typed).toEqual({ title: 'Умная теплица' })
    expect(copy('new').typed).toEqual({ title: 'Другая работа' })
  })

  it('is not sent without a title that the server takes', async () => {
    const saver = open()
    saver.change({ ...typed, title: 'Ой' })
    expect(await saver.flush()).toBeNull()
    expect(calls).toEqual([])
  })

  it('is found again when the answer to its first save got lost', async () => {
    const saver = open()
    saver.change(typed)
    const first = saver.flush()
    await wait(0)
    // The page can be reloaded at this moment
    expect(copy('new').lost).toEqual(['Вода в Есиле'])
    await calls[0]!.lose()
    expect(await first).toBeNull()
    expect(saver.getSnapshot()).toMatchObject({ id: null, values: water, dirty: true, save: 'failed' })

    saver.change({ title: 'Вода в Есиле 2026' })
    await wait(AUTOSAVE_MS)
    await calls[1]!.answer(no('errors.generic'))
    await wait(RETRY_MS[1]!)
    expect(inputs().map(({ title, lostTitles }) => [title, lostTitles])).toEqual([
      ['Вода в Есиле', undefined],
      ['Вода в Есиле 2026', ['Вода в Есиле']],
      ['Вода в Есиле 2026', ['Вода в Есиле', 'Вода в Есиле 2026']],
    ])
    await calls[2]!.answer(ok('1'))
    expect(saver.getSnapshot()).toMatchObject({ id, dirty: false })
    saver.change({ description: 'Метод' })
    await wait(AUTOSAVE_MS)
    expect(inputs()[3]).toEqual({ id, description: 'Метод' })
  })

  it('is found again after a reload in the middle of its first save', async () => {
    const before = open()
    before.change(typed)
    void before.flush()
    await wait(0)

    const saver = open()
    void saver.flush()
    await wait(0)
    expect(inputs()[1]).toEqual({ ...water, hackathonId: null, lostTitles: ['Вода в Есиле'] })
  })

  it('sends no more titles than the action takes', async () => {
    const saver = open()
    for (let i = 1; i <= 25; i++) {
      saver.change({ ...typed, title: `Работа ${i}` })
      void saver.flush()
      await wait(0)
      await calls.at(-1)!.lose()
    }
    expect(calls.at(-1)!.input.lostTitles).toHaveLength(20)
    expect(calls.at(-1)!.input.lostTitles!.at(-1)).toBe('Работа 24')
  })

  it('says why it was refused, and a refused title is not in the database', async () => {
    const saver = open()
    saver.change(typed)
    const answer = saver.flush()
    await wait(0)
    await calls[0]!.answer(no('errors.not_a_verified_student'))
    expect(await answer).toBeNull()
    expect(saver.getSnapshot()).toMatchObject({
      id: null,
      dirty: true,
      save: 'refused',
      refusal: { key: 'errors.not_a_verified_student' },
    })
    expect(copy('new').lost).toEqual([])
    await wait(10 * 60_000)
    expect(calls).toHaveLength(1) // the answer would be the same
  })
})

describe('a draft', () => {
  it('is saved 5 seconds after the last key, and only what has changed', async () => {
    const saver = draft()
    saver.change({ description: 'Ц' })
    await wait(AUTOSAVE_MS - 1)
    saver.change({ description: 'Цель и метод' })
    await wait(AUTOSAVE_MS - 1)
    expect(calls).toEqual([])
    await wait(1)
    expect(inputs()).toEqual([{ id, description: 'Цель и метод' }])
    await calls[0]!.answer(ok('1'))
    await wait(60_000)
    expect(calls).toHaveLength(1)
  })

  it('is saved when a field is left, and at once when the page goes out of sight', async () => {
    const saver = draft()
    saver.soon()
    saver.now()
    await wait(BLUR_MS)
    expect(calls).toEqual([]) // nothing has changed

    saver.change({ subject: 'chemistry' })
    saver.soon()
    await wait(BLUR_MS)
    expect(inputs()).toEqual([{ id, subject: 'chemistry' }])
    await calls[0]!.answer(ok('1'))

    saver.change({ tags: ['вода'] })
    saver.now()
    await wait(0)
    expect(inputs()[1]).toEqual({ id, tags: ['вода'] })
  })

  it('never has two saves on their way, and the newest values win', async () => {
    const saver = draft()
    saver.change({ description: 'Раз' })
    void saver.flush()
    await wait(0)
    saver.change({ description: 'Два' })
    void saver.flush()
    saver.change({ description: 'Три' })
    const last = saver.flush()
    await wait(PATIENCE_MS - 1)
    expect(inputs()).toEqual([{ id, description: 'Раз' }])

    await calls[0]!.answer(ok('1'))
    expect(inputs()).toEqual([
      { id, description: 'Раз' },
      { id, description: 'Три' },
    ])
    expect(saver.getSnapshot()).toMatchObject({ dirty: true, save: 'saving' })
    await calls[1]!.answer(ok('2'))
    expect(await last).toBe(id)
    expect(saver.getSnapshot()).toMatchObject({ dirty: false, save: 'saved' })
  })

  it('takes a space at the end for no change', () => {
    const saver = draft()
    saver.change({ title: 'Вода в  Есиле ' })
    expect(saver.getSnapshot().dirty).toBe(false)
  })

  it('a field that is wrong waits, and the others are saved', async () => {
    const saver = draft()
    saver.change({ title: 'Ой', subject: 'chemistry' })
    const answer = saver.flush()
    await wait(0)
    expect(inputs()).toEqual([{ id, subject: 'chemistry' }])
    await calls[0]!.answer(ok('1'))
    expect(await answer).toBe(id)
    expect(saver.getSnapshot().dirty).toBe(true)
    await wait(60_000)
    expect(calls).toHaveLength(1)

    saver.change({ title: 'Лёд на Есиле' })
    await wait(AUTOSAVE_MS)
    expect(inputs()[1]).toEqual({ id, title: 'Лёд на Есиле' })
  })

  it('a save that fails is tried again, less and less often, and nothing typed is lost', async () => {
    const saver = draft()
    saver.change({ description: 'В поезде' })
    void saver.flush()
    await wait(0)
    for (const pause of [...RETRY_MS, RETRY_MS.at(-1)!]) {
      await calls.at(-1)!.lose()
      expect(saver.getSnapshot()).toMatchObject({ dirty: true, save: 'failed', values: { description: 'В поезде' } })
      expect(copy(id).typed).toEqual({ description: 'В поезде' })
      const before = calls.length
      await wait(pause - 1)
      expect(calls).toHaveLength(before)
      await wait(1)
      expect(calls).toHaveLength(before + 1)
    }
    await calls.at(-1)!.lose()
    // The line is back
    saver.retry()
    await wait(0)
    await calls.at(-1)!.answer(ok('1'))
    expect(saver.getSnapshot()).toMatchObject({ dirty: false, save: 'saved' })
    expect(localStorage).toHaveLength(0)
    const before = calls.length
    saver.retry()
    await wait(60_000)
    expect(calls).toHaveLength(before)
  })

  it('stops waiting for an answer, but takes it when it comes', async () => {
    const saver = draft()
    saver.change({ description: 'Раз' })
    const answer = saver.flush()
    await wait(PATIENCE_MS)
    expect(await answer).toBeNull()
    expect(saver.getSnapshot()).toMatchObject({ dirty: true, save: 'failed' })
    await calls[0]!.answer(ok('1'))
    expect(saver.getSnapshot()).toMatchObject({ dirty: false, save: 'saved' })
    await wait(60_000)
    expect(calls).toHaveLength(1)
  })

  it('stops waiting at once when the line goes, and tries again when it is back', async () => {
    const saver = draft()
    saver.offline() // nothing is on its way yet
    saver.change({ description: 'Раз' })
    const answer = saver.flush()
    await wait(0)
    saver.offline()
    expect(await answer).toBeNull()
    expect(saver.getSnapshot()).toMatchObject({ dirty: true, save: 'failed' })
    saver.retry()
    await wait(0)
    await calls[1]!.answer(ok('1'))
    expect(saver.getSnapshot()).toMatchObject({ dirty: false, save: 'saved' })
  })

  it('an answer that is older than the last one says nothing', async () => {
    const saver = draft()
    saver.change({ description: 'Раз' })
    void saver.flush()
    await wait(PATIENCE_MS)
    saver.change({ description: 'Два' })
    void saver.flush()
    await wait(0)
    await calls[1]!.answer(ok('2026-12-26T10:00:02+00:00'))
    await calls[0]!.answer(ok('2026-12-26T10:00:01+00:00'))
    expect(saver.getSnapshot()).toMatchObject({ dirty: false, save: 'saved' })
    await wait(60_000)
    expect(calls).toHaveLength(2)
  })

  it('a refusal stays on the page until something changes', async () => {
    const saver = draft()
    saver.change({ authorDisplay: 'anonymous' })
    await wait(AUTOSAVE_MS)
    await calls[0]!.answer(no('projects.builder.teamNoAnonymous', 'authorDisplay'))
    await wait(10 * 60_000)
    expect(calls).toHaveLength(1)
    expect(saver.getSnapshot()).toMatchObject({ save: 'refused', refusal: { field: 'authorDisplay' }, dirty: true })

    saver.change({ authorDisplay: 'name' })
    await wait(AUTOSAVE_MS)
    expect(inputs()[1]).toEqual({ id, authorDisplay: 'name' })
    expect(saver.getSnapshot().refusal).toBeNull()
  })
})

describe('leaving the page', () => {
  it('saves nothing by itself while it asks', async () => {
    const saver = draft()
    saver.change({ description: 'Метод' })
    saver.soon()
    saver.hold(true)
    await wait(60_000)
    saver.now()
    expect(calls).toEqual([])
    // «Сохранить и выйти»
    void saver.flush()
    await wait(0)
    expect(calls).toHaveLength(1)
  })

  it('goes on saving when the question was closed', async () => {
    const saver = draft()
    saver.change({ description: 'Метод' })
    saver.hold(true)
    saver.hold(false)
    await wait(AUTOSAVE_MS)
    expect(inputs()).toEqual([{ id, description: 'Метод' }])
  })

  it('«Выйти без сохранения» leaves the draft as it was saved last, here and in the database', async () => {
    const saver = draft()
    saver.change({ description: 'Метод' })
    expect(copy(id).typed).toEqual({ description: 'Метод' })
    saver.hold(true)
    saver.drop()
    saver.close()
    await wait(60_000)
    expect(calls).toEqual([])
    expect(draft().getSnapshot()).toMatchObject({ values: water, dirty: false })
  })

  it('«Выйти без сохранения» forgets it too when a save is still on its way', async () => {
    const saver = draft()
    saver.change({ description: 'Раз' })
    void saver.flush()
    await wait(0)
    saver.change({ description: 'Два' })
    saver.drop()
    await calls[0]!.answer(ok('1'))
    await wait(60_000)
    expect(calls).toHaveLength(1)
    expect(localStorage).toHaveLength(0)
  })

  it('saves what is left when the page goes, and the device keeps it until the answer', async () => {
    const saver = draft()
    saver.change({ description: 'Метод' })
    saver.close()
    await wait(0)
    expect(inputs()).toEqual([{ id, description: 'Метод' }])
    expect(copy(id).typed).toEqual({ description: 'Метод' })
    await calls[0]!.answer(ok('1'))
    expect(localStorage).toHaveLength(0)
  })
})

describe('the copy on the device', () => {
  it('brings back what was typed and saves it', async () => {
    left({ description: 'Метод', tags: ['вода'] })
    const saver = draft()
    expect(saver.getSnapshot()).toMatchObject({
      values: { ...water, description: 'Метод', tags: ['вода'] },
      dirty: true,
    })
    await wait(AUTOSAVE_MS)
    expect(inputs()).toEqual([{ id, description: 'Метод', tags: ['вода'] }])
  })

  it('takes over what was written elsewhere since then, and asks about the text that both have changed', async () => {
    left({ description: 'Метод', tags: ['вода'] })
    const theirs = 'Новее, с другого телефона'
    for (let visit = 1; visit <= 2; visit++) {
      const saver = draft({ ...water, title: 'Лёд на Есиле', description: theirs })
      expect(saver.getSnapshot()).toMatchObject({
        values: { ...water, title: 'Лёд на Есиле', description: 'Метод', tags: ['вода'] },
        asked: { description: theirs },
        dirty: true,
      })
      saver.close() // the question is not answered yet
      await calls.at(-1)!.answer(ok(`${visit}`))
      expect(inputs().at(-1)).toEqual({ id, tags: ['вода'] })
      expect(copy(id).typed).toEqual({ description: 'Метод' })
      left({ description: 'Метод', tags: ['вода'] })
    }
  })

  it('knows its own text when the page went before the answer', async () => {
    const before = draft()
    before.change({ description: 'Раз' })
    void before.flush()
    await wait(0)
    before.change({ description: 'Раз, два' })

    // The save has arrived: nobody else has written anything
    const saver = draft({ ...water, description: 'Раз' }, '1')
    expect(saver.getSnapshot()).toMatchObject({ values: { description: 'Раз, два' }, asked: {}, dirty: true })
  })

  it('belongs to whoever has typed it: the next student on this phone reads nothing of it', async () => {
    open().change(typed)
    left({ description: 'Метод' })
    const next = { viewerId: '20000000-0000-4000-a000-000000000002' }
    const theirs = open(next)
    expect(theirs.getSnapshot()).toMatchObject({ values: empty, dirty: false })
    expect(open({ ...next, id, version: '0', values: water }).getSnapshot()).toMatchObject({
      values: water,
      dirty: false,
    })
    theirs.change({ title: 'Другая работа' })

    // And it is still there for the one who comes back
    expect(open().getSnapshot().values).toEqual(water)
    expect(draft().getSnapshot().values.description).toBe('Метод')
  })

  it('without a person in its key is nobody’s', () => {
    const old = { v: 1, typed: { title: 'Чей это текст' }, base: { title: '' }, sent: [], lost: [] }
    localStorage.setItem('qadam:work:new', JSON.stringify(old))
    expect(open().getSnapshot()).toMatchObject({ values: empty, dirty: false })
  })

  it.each(['', '{', 'null', '{"v":2}', '{"v":1,"typed":{"type":"poem"},"base":{},"lost":[]}'])(
    'is ignored when it is no copy of ours: %s',
    (text) => {
      localStorage.setItem(`qadam:work:${me}:${id}`, text)
      expect(draft().getSnapshot()).toMatchObject({ values: water, dirty: false })
    },
  )

  it('is not needed: a blocked storage changes nothing else', async () => {
    const blocked = () => {
      throw new DOMException('no', 'SecurityError')
    }
    for (const method of ['getItem', 'setItem', 'removeItem'] as const)
      vi.spyOn(Storage.prototype, method).mockImplementation(blocked)
    const saver = open()
    saver.change(typed)
    const answer = saver.flush()
    await wait(0)
    await calls[0]!.answer(ok('1'))
    expect(await answer).toBe(id)
    expect(saver.getSnapshot()).toMatchObject({ dirty: false, save: 'saved' })
  })
})

describe('the teacher who was picked for it: the database learns of him only when the work is sent', () => {
  const of = (id: string | null) => ({ viewerId: me, id, hackathonId: null })
  const elena = { id: 'elena', before: null }
  const marat = { id: 'marat', before: null }

  it('goes over to the draft as soon as there is one', async () => {
    const saver = open()
    saver.change(typed)
    keepReviewer(of(null), elena)
    void saver.flush()
    await wait(0)
    await calls[0]!.answer(ok('1'))
    expect([readReviewer(of(null)), readReviewer(of(id))]).toEqual([null, elena])
    expect(readReviewer({ ...of(id), viewerId: 'somebody else' })).toBeNull()
  })

  it('stays while the draft is saved, and until it has really been sent', async () => {
    keepReviewer(of(id), elena)
    const saver = draft()
    saver.change({ description: 'Метод' })
    void saver.flush()
    await wait(0)
    await calls[0]!.answer(ok('1'))
    await saver.submit(async () => no('errors.generic') as ActionResult<never>)
    expect(readReviewer(of(id))).toEqual(elena)
    await saver.submit(async () => ({ ok: true, data: undefined }))
    expect(localStorage).toHaveLength(0)
  })

  it('«Выйти без сохранения» leaves the one that was picked before this visit', () => {
    keepReviewer(of(id), elena)
    const saver = draft()
    keepReviewer(of(id), marat)
    saver.drop()
    expect(readReviewer(of(id))).toEqual(elena)

    const another = open()
    keepReviewer(of(null), marat)
    another.drop()
    expect(readReviewer(of(null))).toBeNull()
  })

  it.each(['', '{', 'null', '{"id":"elena"}', '{"v":1,"id":7,"before":null}'])('is nobody when it reads %s', (text) => {
    localStorage.setItem(`qadam:work:${me}:${id}:reviewer`, text)
    expect(readReviewer(of(id))).toBeNull()
  })
})

describe('somebody else has the same draft open', () => {
  it('every save says which version this page has seen', async () => {
    const saver = open()
    saver.change(typed)
    void saver.flush()
    await wait(0)
    await calls[0]!.answer(ok('1'))
    for (const [n, description] of ['Раз', 'Два'].entries()) {
      saver.change({ description })
      void saver.flush()
      await wait(0)
      await calls[n + 1]!.answer(ok(`${n + 2}`))
    }
    expect(versions()).toEqual([undefined, '1', '2'])
    expect(saver.getSnapshot().version).toBe('3')
  })

  it('their changes come to the page, and mine are saved after them', async () => {
    const saver = draft()
    saver.change({ description: 'Метод', links: [link('mine')] })
    const answer = saver.flush()
    await wait(0)
    await calls[0]!.answer(newer('5', { title: 'Лёд на Есиле', links: [link('theirs')] }))
    expect(saver.getSnapshot().save).toBe('saving')
    expect(inputs()[1]).toEqual({ id, description: 'Метод', links: [link('theirs'), link('mine')] })
    expect(versions()).toEqual(['0', '5'])

    await calls[1]!.answer(ok('6'))
    expect(await answer).toBe(id)
    expect(saver.getSnapshot()).toMatchObject({
      values: { ...water, title: 'Лёд на Есиле', description: 'Метод', links: [link('theirs'), link('mine')] },
      asked: {},
      dirty: false,
      save: 'saved',
    })
    expect(localStorage).toHaveLength(0)
  })

  it('a text that both have changed waits until somebody has chosen, and the rest is saved', async () => {
    const saver = draft()
    saver.change({ description: 'Мой', subject: 'chemistry' })
    const answer = saver.flush()
    await wait(0)
    await calls[0]!.answer(newer('5', { description: 'Их' }))
    expect(inputs()[1]).toEqual({ id, subject: 'chemistry' })
    await calls[1]!.answer(ok('6'))
    expect(await answer).toBe(id)
    const asking = { values: { description: 'Мой' }, asked: { description: 'Их' }, dirty: true }
    expect(saver.getSnapshot()).toMatchObject(asking)
    expect(waitingFields(saver.getSnapshot())).toEqual({ description: { key: 'projects.builder.chooseDescription' } })
    expect(copy(id)).toMatchObject({ typed: { description: 'Мой' }, base: { description: 'Цель' } })
    await wait(60_000)
    expect(calls).toHaveLength(2)

    // It is still the question when they go on writing
    saver.change({ tags: ['лёд'], description: 'Мой, ещё' })
    void saver.flush()
    await wait(0)
    await calls[2]!.answer(newer('7', { subject: 'chemistry', description: 'Их, ещё' }))
    await calls[3]!.answer(ok('8'))
    expect(saver.getSnapshot()).toMatchObject({
      values: { description: 'Мой, ещё', tags: ['лёд'] },
      asked: { description: 'Их, ещё' },
    })
  })

  const asked = async () => {
    const saver = draft()
    saver.change({ description: 'Мой', title: 'Моё название' })
    void saver.flush()
    await wait(0)
    await calls[0]!.answer(newer('5', { description: 'Их', title: 'Их название' }))
    expect(calls).toHaveLength(1)
    return saver
  }

  it('«Оставить мой» writes over the other text, now that it was read', async () => {
    const saver = await asked()
    saver.settle('description', 'mine')
    expect(saver.getSnapshot()).toMatchObject({ values: { description: 'Мой' }, asked: { title: 'Их название' } })
    await wait(BLUR_MS)
    expect(calls.slice(1).map(({ input }) => input)).toEqual([{ id, version: '5', description: 'Мой' }])
    await calls[1]!.answer(ok('6'))
    saver.settle('title', 'mine')
    await wait(BLUR_MS)
    expect(calls[2]!.input).toEqual({ id, version: '6', title: 'Моё название' })
    await calls[2]!.answer(ok('7'))
    expect(saver.getSnapshot()).toMatchObject({ asked: {}, dirty: false })
    expect(localStorage).toHaveLength(0)
  })

  it('«Взять этот» shows the other text, and there is nothing to save', async () => {
    const saver = await asked()
    saver.settle('description', 'theirs')
    saver.settle('title', 'theirs')
    saver.settle('title', 'mine') // a second tap
    expect(saver.getSnapshot()).toMatchObject({
      values: { ...water, description: 'Их', title: 'Их название' },
      asked: {},
      dirty: false,
    })
    expect(localStorage).toHaveLength(0)
    await wait(60_000)
    expect(calls).toHaveLength(1)
  })

  it('my own save whose answer got lost is nobody else', async () => {
    const saver = draft()
    saver.change({ description: 'Раз' })
    void saver.flush()
    await wait(0)
    await calls[0]!.lose() // but it has arrived
    saver.change({ description: 'Раз, два' })
    void saver.flush()
    await wait(0)
    await calls[1]!.answer(newer('1', { description: 'Раз' }))
    expect(saver.getSnapshot()).toMatchObject({ values: { description: 'Раз, два' }, asked: {} })
    expect(calls[2]!.input).toEqual({ id, version: '1', description: 'Раз, два' })
  })

  it('what may be in the database is taken back there too', async () => {
    const saver = draft()
    saver.change({ description: 'Раз' })
    void saver.flush()
    await wait(0)
    await calls[0]!.lose()
    saver.change({ description: water.description })
    expect(saver.getSnapshot().dirty).toBe(true)
    await wait(AUTOSAVE_MS)
    expect(inputs()[1]).toEqual({ id, description: 'Цель' })
    await calls[1]!.answer(ok('1'))
    expect(saver.getSnapshot()).toMatchObject({ dirty: false, save: 'saved' })
  })

  it('does not run after somebody who is always faster', async () => {
    const saver = draft()
    saver.change({ subject: 'chemistry' })
    const answer = saver.flush()
    await wait(0)
    for (let n = 1; n <= ROUNDS; n++) await calls.at(-1)!.answer(newer(`${n}`, { description: `${n}` }))
    expect(await answer).toBeNull()
    expect(calls).toHaveLength(ROUNDS)
    expect(saver.getSnapshot()).toMatchObject({ dirty: true, save: 'failed', values: { subject: 'chemistry' } })
    await wait(RETRY_MS[0]!)
    expect(versions().at(-1)).toBe(`${ROUNDS}`)
  })

  it('an answer that comes too late moves nothing back', async () => {
    const saver = draft()
    saver.change({ description: 'Раз' })
    void saver.flush()
    await wait(PATIENCE_MS)
    saver.change({ description: 'Два' })
    void saver.flush()
    await wait(0)
    await calls[1]!.answer(newer('1', { description: 'Раз' }))
    await calls[0]!.answer(ok('1'))
    expect(inputs()[2]).toEqual({ id, description: 'Два' })
    await calls[2]!.answer(ok('2'))
    expect(saver.getSnapshot()).toMatchObject({ version: '2', dirty: false, values: { description: 'Два' } })
  })

  it('«Выйти без сохранения» saves nothing after their changes', async () => {
    const saver = draft()
    saver.change({ description: 'Метод' })
    void saver.flush()
    await wait(0)
    saver.drop()
    await calls[0]!.answer(newer('5', { title: 'Лёд на Есиле' }))
    await wait(60_000)
    expect(calls).toHaveLength(1)
    expect(localStorage).toHaveLength(0)
  })
})

describe('sending the work', () => {
  type Sent = ActionResult<{ firstSubmit: boolean }>
  const sent: Sent = { ok: true, data: { firstSubmit: true } }
  const changed = { ok: false, error: { key: 'projects.builder.draftChanged' } } as const
  const send = vi.fn<(draft: { workId: string; version: string }) => Promise<Sent>>()
  beforeEach(() => void send.mockReset().mockResolvedValue(sent))

  it('comes after everything is saved, and says which version was sent', async () => {
    const saver = draft()
    saver.change({ description: 'Метод' })
    const answer = saver.submit(send)
    await wait(0)
    expect(send).not.toHaveBeenCalled()
    await calls[0]!.answer(ok('1'))
    expect(await answer).toEqual(sent)
    expect(send.mock.calls).toEqual([[{ workId: id, version: '1' }]])
  })

  it('asks the server first when nothing had to be saved, and only once', async () => {
    expect(await draft().submit(send)).toEqual(sent)
    expect(send.mock.calls).toEqual([[{ workId: id, version: '0' }]])
    expect(calls).toEqual([])
  })

  it('does not come when the draft is not saved', async () => {
    const saver = draft()
    saver.change({ description: 'Метод' })
    const answer = saver.submit(send)
    await wait(0)
    await calls[0]!.lose()
    expect(await answer).toEqual({ ok: false, error: { key: 'projects.builder.saveFailed' } })
    const refused = saver.submit(send)
    await wait(0)
    await calls[1]!.answer(no('errors.forbidden'))
    expect(await refused).toEqual({ ok: false, error: { key: 'errors.forbidden', field: undefined } })
    expect(send).not.toHaveBeenCalled()
  })

  it('does not come when somebody else has just written: they have not seen it', async () => {
    const saver = draft()
    saver.change({ subject: 'chemistry' })
    const answer = saver.submit(send)
    await wait(0)
    await calls[0]!.answer(newer('5', { description: 'Их' }))
    await calls[1]!.answer(ok('6'))
    expect(await answer).toEqual(changed)
    expect(saver.getSnapshot().values).toMatchObject({ subject: 'chemistry', description: 'Их' })
    expect(await saver.submit(send)).toEqual(sent)
    expect(send.mock.calls).toEqual([[{ workId: id, version: '6' }]])
  })

  it('names the text that has to be chosen', async () => {
    const saver = draft()
    saver.change({ description: 'Мой', title: 'Ой' })
    const answer = saver.submit(send)
    await wait(0)
    await calls[0]!.answer(newer('5', { description: 'Их' }))
    expect(await answer).toEqual({
      ok: false,
      error: {
        key: 'projects.builder.errTitle',
        field: 'title',
        more: [{ key: 'projects.builder.chooseDescription', field: 'description' }],
      },
    })
    expect(send).not.toHaveBeenCalled()
  })

  it('shows what the server has found newer, before it is sent', async () => {
    const saver = draft()
    send.mockResolvedValueOnce(changed)
    const answer = saver.submit(send)
    await wait(0)
    expect(calls.map(({ input }) => input)).toEqual([{ id, version: '0' }])
    await calls[0]!.answer(newer('5', { description: 'Их' }))
    expect(await answer).toEqual(changed)
    expect(saver.getSnapshot()).toMatchObject({ values: { description: 'Их' }, version: '5', dirty: false })
    expect(send).toHaveBeenCalledOnce()
  })

  it('is not held up by a field of the editor that this page does not show', async () => {
    left({ title: 'Лёд на Есиле' })
    const saver = draft({ ...water, title: 'Вода в Нуре' })
    expect(saver.getSnapshot().asked).toEqual({ title: 'Вода в Нуре' })
    expect(await saver.submit(send, ['description', 'links'])).toEqual(sent)
    expect(await saver.submit(send)).toMatchObject({ error: { field: 'title' } })
  })

  it('does not come when nobody answers what is new', async () => {
    const saver = draft()
    send.mockResolvedValueOnce(changed)
    const answer = saver.submit(send)
    await wait(0)
    await calls[0]!.lose()
    expect(await answer).toEqual({ ok: false, error: { key: 'projects.builder.saveFailed' } })
  })

  it('goes on by itself when the page shows everything already', async () => {
    const saver = draft()
    send.mockResolvedValueOnce(changed) // a new cover
    const answer = saver.submit(send)
    await wait(0)
    await calls[0]!.answer(newer('5', {}))
    expect(await answer).toEqual(sent)
    expect(send.mock.calls.map(([{ version }]) => version)).toEqual(['0', '5'])
  })

  it('ends when the server says so for ever', async () => {
    const saver = draft()
    send.mockResolvedValue(changed)
    const answer = saver.submit(send)
    for (let n = 1; n <= ROUNDS; n++) {
      await wait(0)
      await calls.at(-1)!.answer(newer(`${n}`, {}))
    }
    expect(await answer).toEqual(changed)
  })
})
