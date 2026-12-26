import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EditableFile } from '@/features/works/types'
import type { ActionResult } from '@/lib/errors'
import {
  createClient,
  FakeXhr,
  findRow,
  getSession,
  libraryUpload,
  removeObjects,
  resetStorage,
  settle,
  VIEWER,
} from './fake-storage'

// The files of a work while somebody edits them (P4-S2, §5.4): the real queue and the real upload in front of a Storage
// and Server Actions that answer what the test wants.
type Input = Record<string, unknown>
const action = <T = undefined>() => vi.fn<(input: Input) => Promise<ActionResult<T>>>()
const actions = {
  attachWorkFile: action<{ id: string }>(),
  renameWorkFile: action(),
  reorderWorkFiles: action(),
  removeWorkFile: action(),
  setWorkCover: action(),
  getWorkFileUrl: action<{ url: string }>(),
}
const { compressImage, PhotoError } = vi.hoisted(() => ({
  compressImage: vi.fn<(photo: Blob, maxSide?: number) => Promise<Blob>>(),
  PhotoError: class extends Error {},
}))
vi.mock('@/features/works/actions', () => actions)
vi.mock('@/features/works/compress', () => ({ compressImage, PhotoError }))
vi.mock('@/lib/supabase/client', () => ({ createClient }))
const { coverWithout, createFileQueue, filesOf, isBusy } = await import('@/features/works/file-queue')

const WORK = '50000000-0000-4000-a000-000000000001'
const MB = 1024 * 1024
const OK: ActionResult = { ok: true, data: undefined }
const no = (key: string) => ({ ok: false, error: { key } }) as const

const ensureWork = vi.fn<() => Promise<string | null>>()
const onSettled = vi.fn()
const onError = vi.fn()

type Start = Parameters<typeof createFileQueue>[0]
function open(start: Partial<Start> = {}) {
  const queue = createFileQueue({ viewerId: VIEWER, workId: WORK, files: [], hasCover: false, usedBytes: 0, ...start })
  queue.connect({ ensureWork, sizeLabel: (bytes) => `${bytes} B`, onSettled, onError }, null)
  return queue
}
type Queue = ReturnType<typeof open>

/** A file that says it is `size` bytes long */
const picked = (name: string, type = 'application/pdf', size = 5) =>
  Object.defineProperty(new File(['bytes'], name, { type }), 'size', { value: size })
const photo = (name = 'IMG_0412.png') => picked(name, 'image/png', 9 * MB)
const jpeg = (size = 400) => Object.defineProperty(new Blob(['jpeg'], { type: 'image/jpeg' }), 'size', { value: size })
const saved = (id: string, more: Partial<EditableFile> = {}): EditableFile => ({
  id,
  position: 1,
  name: `${id}.pdf`,
  kind: 'pdf',
  sizeBytes: 5,
  sizeLabel: '5 B',
  thumbUrl: null,
  ...more,
})

const names = (queue: Queue) => queue.getSnapshot().items.map((item) => item.name)
const states = (queue: Queue) => queue.getSnapshot().items.map((item) => item.state)
const key = (queue: Queue, name: string) => queue.getSnapshot().items.find((item) => item.name === name)!.key
const answer = async (n: number, status = 200, body = {}) => {
  FakeXhr.sent[n]!.answer(status, body)
  await settle()
}
const removed = () => removeObjects.mock.calls.flatMap(([paths]) => paths as string[])
const add = async (queue: Queue, ...files: File[]) => {
  queue.add(files)
  await settle()
}

beforeEach(() => {
  resetStorage()
  for (const mock of [ensureWork, onSettled, onError, compressImage]) mock.mockReset()
  for (const mock of Object.values(actions)) mock.mockReset().mockResolvedValue(OK as never)
  let n = 0
  actions.attachWorkFile.mockImplementation(async () => ({ ok: true, data: { id: `file-${++n}` } }))
  ensureWork.mockResolvedValue(WORK)
  compressImage.mockImplementation(async () => jpeg())
  URL.createObjectURL = vi.fn(() => 'blob:thumb')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => vi.unstubAllGlobals())

describe('uploading', () => {
  it('sends two files at once and keeps the order in which they were picked', async () => {
    const queue = open()
    await add(queue, picked('a.pdf'), picked('b.pdf'), picked('c.pdf'))
    expect(states(queue)).toEqual(['uploading', 'uploading', 'queued'])
    expect(FakeXhr.sent).toHaveLength(2)
    expect(isBusy(queue.getSnapshot())).toBe(true)

    await answer(1)
    expect(states(queue)).toEqual(['uploading', 'done', 'uploading'])
    expect(FakeXhr.sent).toHaveLength(3)
    await answer(2)
    await answer(0)
    expect(states(queue)).toEqual(['done', 'done', 'done'])
    expect(isBusy(queue.getSnapshot())).toBe(false)
    expect(names(queue)).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
    expect(actions.attachWorkFile.mock.calls.map(([input]) => [input.fileName, input.sortOrder])).toEqual([
      ['b.pdf', 2],
      ['c.pdf', 3],
      ['a.pdf', 1],
    ])
    expect(actions.reorderWorkFiles).not.toHaveBeenCalled() // the numbers already say it
  })

  it('registers what was sent, under a random path', async () => {
    const queue = open({ usedBytes: 10 })
    await add(queue, picked('Отчёт Айши.pdf'))
    await answer(0)
    const { path } = FakeXhr.sent[0]!
    expect(path).toMatch(new RegExp(`^${WORK}/[0-9a-f-]{36}\\.pdf$`))
    expect(actions.attachWorkFile).toHaveBeenCalledWith({
      workId: WORK,
      storagePath: path,
      fileName: 'Отчёт Айши.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 5,
      sortOrder: 1,
    })
    expect(filesOf(queue.getSnapshot())).toEqual([saved('file-1', { name: 'Отчёт Айши.pdf' })])
    expect(queue.getSnapshot().usedBytes).toBe(15)
    expect(onSettled).toHaveBeenCalledWith(expect.objectContaining({ name: 'Отчёт Айши.pdf', state: 'done' }))
    expect(removeObjects).not.toHaveBeenCalled()
  })

  it('knows how far every file is', async () => {
    const queue = open()
    await add(queue, picked('a.pdf'), picked('b.pdf'))
    FakeXhr.sent[0]!.progress(1, 4)
    FakeXhr.sent[1]!.progress(3, 4)
    expect(queue.getSnapshot().items.map((item) => item.progress)).toEqual([25, 75])
  })

  it('asks for the draft once, however many files wait for it', async () => {
    const queue = open({ workId: null })
    await add(queue, picked('a.pdf'), picked('b.pdf'))
    expect(ensureWork).toHaveBeenCalledTimes(1)
    expect(FakeXhr.sent.map(({ path }) => path.split('/')[0])).toEqual([WORK, WORK])
  })

  it('sends nothing without a draft, and tries again when somebody asks for it', async () => {
    ensureWork.mockResolvedValueOnce(null)
    const queue = open({ workId: null })
    await add(queue, picked('a.pdf'))
    expect(states(queue)).toEqual(['error'])
    expect(FakeXhr.sent).toEqual([])
    await queue.retry(key(queue, 'a.pdf'))
    await settle()
    await answer(0)
    expect(states(queue)).toEqual(['done'])
  })
})

describe('what may not come into a work', () => {
  it('never reaches Storage, and says why', async () => {
    const queue = open()
    await add(
      queue,
      picked('фильм.mov', 'video/quicktime'),
      picked('photo.heic', 'image/heic'),
      picked('empty.pdf', 'application/pdf', 0),
      picked('big.pdf', 'application/pdf', 21 * MB),
      picked('photo.png', 'image/png', 51 * MB),
      picked('ok.pdf'),
    )
    expect(queue.getSnapshot().refused.map(({ name, reason, ext, maxMb, video }) => [name, reason, ext, maxMb, video]))
      // prettier-ignore
      .toEqual([
        ['фильм.mov', 'type', 'MOV', 20, true],
        ['photo.heic', 'heic', 'HEIC', 20, false],
        ['empty.pdf', 'empty', 'PDF', 20, false],
        ['big.pdf', 'size', 'PDF', 20, false],
        ['photo.png', 'size', 'PNG', 50, false],
      ])
    expect(names(queue)).toEqual(['ok.pdf'])
    expect(FakeXhr.sent).toHaveLength(1)
    // The next pick starts a new list
    await add(queue, picked('b.pdf'))
    expect(queue.getSnapshot().refused).toEqual([])
  })

  it('takes twenty files and 100 MB of a student, waiting ones included', async () => {
    const full = open({ files: Array.from({ length: 18 }, (_, i) => saved(`old-${i}`)) })
    await add(full, picked('19.pdf'), picked('20.pdf'), picked('21.pdf'))
    expect(full.getSnapshot().items).toHaveLength(20)
    expect(full.getSnapshot().refused).toMatchObject([{ name: '21.pdf', reason: 'count' }])

    const heavy = open({ usedBytes: 70 * MB })
    await add(heavy, ...['a', 'b'].map((name) => picked(`${name}.pdf`, 'application/pdf', 20 * MB)))
    expect(names(heavy)).toEqual(['a.pdf'])
    expect(heavy.getSnapshot().refused).toMatchObject([{ name: 'b.pdf', reason: 'quota' }])
  })

  it('leaves the last word to the database: its answer stands on the row and the object goes away', async () => {
    actions.attachWorkFile.mockResolvedValue(no('errors.storage_quota_exceeded'))
    const queue = open()
    await add(queue, picked('a.pdf'))
    await answer(0)
    expect(queue.getSnapshot().items).toMatchObject([
      { state: 'error', error: { key: 'errors.storage_quota_exceeded' } },
    ])
    expect(removed()).toEqual([FakeXhr.sent[0]!.path])
    expect(filesOf(queue.getSnapshot())).toEqual([])
    expect(queue.getSnapshot().usedBytes).toBe(0)
  })

  it('believes Storage when it says that a file is too big, or that the work is not ours', async () => {
    const queue = open()
    await add(queue, picked('a.pdf'), picked('b.pdf'))
    await answer(0, 400, { statusCode: '413' })
    expect(queue.getSnapshot().refused).toMatchObject([{ name: 'a.pdf', reason: 'size', maxMb: 20 }])
    await answer(1, 400, { statusCode: '403' })
    expect(queue.getSnapshot().items).toMatchObject([{ name: 'b.pdf', error: { key: 'errors.forbidden' } }])
  })
})

describe('photos', () => {
  it('sends a smaller JPEG with the name of a JPEG, one photo after the other', async () => {
    const first = Promise.withResolvers<Blob>()
    compressImage.mockReturnValueOnce(first.promise)
    const queue = open()
    await add(queue, photo('Схема.PNG'), photo('b.png'))
    expect(queue.getSnapshot().items).toMatchObject([
      { name: 'Схема.jpg', preparing: true, sizeLabel: '' },
      { name: 'b.jpg', preparing: true },
    ])
    expect(compressImage).toHaveBeenCalledTimes(1) // two at once are too much for the memory of a phone

    const smaller = jpeg(1234)
    first.resolve(smaller)
    await settle()
    expect(queue.getSnapshot().items[0]).toMatchObject({
      preparing: false,
      sizeBytes: 1234,
      sizeLabel: '1234 B',
      thumbUrl: 'blob:thumb',
    })
    expect(FakeXhr.sent[0]!.body).toBe(smaller)
    expect(FakeXhr.sent[0]!.path).toMatch(/\.jpg$/)
    await answer(0)
    expect(actions.attachWorkFile.mock.calls[0]![0]).toMatchObject({
      fileName: 'Схема.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1234,
    })
  })

  it('is refused when it cannot be decoded, and never sent as it is', async () => {
    compressImage.mockRejectedValue(new PhotoError())
    const queue = open()
    await add(queue, photo('broken.png'))
    expect(names(queue)).toEqual([])
    expect(queue.getSnapshot().refused).toMatchObject([{ name: 'broken.png', reason: 'decode' }])
    expect([FakeXhr.sent, libraryUpload.mock.calls]).toEqual([[], []])
  })

  it('can be tried again when the code that makes it smaller did not load', async () => {
    compressImage.mockRejectedValueOnce(new Error('ChunkLoadError'))
    const queue = open()
    await add(queue, photo())
    expect(states(queue)).toEqual(['error'])
    expect(FakeXhr.sent).toEqual([])
    await queue.retry(key(queue, 'IMG_0412.jpg'))
    await settle()
    expect(FakeXhr.sent).toHaveLength(1)
  })

  it('counts for the 100 MB as it is sent', async () => {
    compressImage.mockResolvedValue(jpeg(2 * MB))
    const queue = open({ usedBytes: 99 * MB })
    await add(queue, photo())
    expect(queue.getSnapshot().refused).toMatchObject([{ name: 'IMG_0412.png', reason: 'quota' }])
    expect(FakeXhr.sent).toEqual([])
  })
})

describe('cancel', () => {
  it('takes a waiting file away without a request', async () => {
    const queue = open()
    await add(queue, picked('a.pdf'), picked('b.pdf'), picked('c.pdf'))
    queue.cancel(key(queue, 'c.pdf'))
    await answer(0)
    await answer(1)
    expect(names(queue)).toEqual(['a.pdf', 'b.pdf'])
    expect(FakeXhr.sent).toHaveLength(2)
  })

  it('stops an upload, takes its object away and goes on with the next file', async () => {
    const queue = open()
    await add(queue, picked('a.pdf'), picked('b.pdf'), picked('c.pdf'))
    const [first] = FakeXhr.sent
    queue.cancel(key(queue, 'a.pdf'))
    expect(first!.aborted).toBe(true)
    await settle()
    expect(names(queue)).toEqual(['b.pdf', 'c.pdf'])
    expect(removed()).toEqual([first!.path])
    expect(FakeXhr.sent).toHaveLength(3)
    expect(onSettled).not.toHaveBeenCalled()
  })

  it('takes a file out of the work again that was registered at the same moment', async () => {
    const late = Promise.withResolvers<ActionResult<{ id: string }>>()
    actions.attachWorkFile.mockReturnValue(late.promise)
    const queue = open()
    await add(queue, picked('a.pdf'))
    await answer(0)
    queue.cancel(key(queue, 'a.pdf'))
    late.resolve({ ok: true, data: { id: 'file-9' } })
    await settle()
    expect(actions.removeWorkFile).toHaveBeenCalledWith({ fileId: 'file-9' })
    expect(queue.getSnapshot()).toMatchObject({ items: [], usedBytes: 0 })
  })

  it('shows the file again when the server keeps it', async () => {
    const late = Promise.withResolvers<ActionResult<{ id: string }>>()
    actions.attachWorkFile.mockReturnValue(late.promise)
    actions.removeWorkFile.mockResolvedValue(no('errors.forbidden'))
    const queue = open()
    await add(queue, picked('a.pdf'))
    await answer(0)
    queue.cancel(key(queue, 'a.pdf'))
    late.resolve({ ok: true, data: { id: 'file-9' } })
    await settle()
    expect(filesOf(queue.getSnapshot())).toEqual([saved('file-9', { name: 'a.pdf' })])
    expect(onError).toHaveBeenCalledWith({ key: 'errors.forbidden' })
  })

  it('gives up everything on its way when the list leaves the page', async () => {
    const queue = open({ files: [saved('old')] })
    await add(queue, picked('a.pdf'), picked('b.pdf'), picked('c.pdf'))
    queue.close()
    await settle()
    expect(FakeXhr.sent.map((xhr) => xhr.aborted)).toEqual([true, true])
    expect(removed()).toEqual(FakeXhr.sent.map((xhr) => xhr.path))
    expect(names(queue)).toEqual(['old.pdf'])
  })
})

describe('retry', () => {
  const offline = () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValueOnce(false)

  it('sends a file again under a new path and takes the old object away', async () => {
    const queue = open()
    await add(queue, picked('a.pdf'))
    offline()
    await answer(0, 0)
    expect(queue.getSnapshot().items).toMatchObject([{ state: 'error', error: null }])
    expect(onSettled).toHaveBeenCalledWith(expect.objectContaining({ state: 'error' }))

    expect(await queue.retry(key(queue, 'a.pdf'))).toEqual(OK)
    await settle()
    const [first, second] = FakeXhr.sent
    expect(second!.path).not.toBe(first!.path)
    expect(removed()).toEqual([first!.path])
    await answer(1)
    expect(states(queue)).toEqual(['done'])
    expect(actions.attachWorkFile).toHaveBeenCalledTimes(1)
  })

  it('does not make a photo smaller twice', async () => {
    const queue = open()
    await add(queue, photo())
    offline()
    await answer(0, 0)
    const calls = compressImage.mock.calls.length
    await queue.retry(key(queue, 'IMG_0412.jpg'))
    await settle()
    expect(FakeXhr.sent).toHaveLength(2)
    expect(compressImage).toHaveBeenCalledTimes(calls)
  })

  it('finds a file that is in the work although the answer got lost', async () => {
    actions.attachWorkFile.mockRejectedValue(new Error('Failed to fetch'))
    findRow.mockResolvedValue({ data: { id: 'file-7' }, error: null })
    const queue = open()
    await add(queue, picked('a.pdf'))
    await answer(0)
    expect(filesOf(queue.getSnapshot())).toMatchObject([{ id: 'file-7' }])
    expect(removeObjects).not.toHaveBeenCalled()
  })

  it('looks for it before it sends a file once more', async () => {
    actions.attachWorkFile.mockRejectedValue(new Error('Failed to fetch'))
    findRow.mockResolvedValue({ data: null, error: { message: 'offline' } })
    const queue = open()
    await add(queue, picked('a.pdf'))
    await answer(0)
    await queue.retry(key(queue, 'a.pdf'))
    await settle()
    expect(states(queue)).toEqual(['error'])
    expect(removeObjects).not.toHaveBeenCalled() // it may belong to a row

    findRow.mockResolvedValue({ data: { id: 'file-7' }, error: null })
    await queue.retry(key(queue, 'a.pdf'))
    await settle()
    expect(filesOf(queue.getSnapshot())).toMatchObject([{ id: 'file-7' }])
    expect(FakeXhr.sent).toHaveLength(1)
  })

  it('needs a place in the work', async () => {
    const queue = open({ files: Array.from({ length: 19 }, (_, i) => saved(`old-${i}`)) })
    await add(queue, picked('a.pdf'))
    offline()
    await answer(0, 0)
    await add(queue, picked('b.pdf'))
    expect(await queue.retry(key(queue, 'a.pdf'))).toEqual(no('errors.too_many_files'))
    expect(states(queue).at(-2)).toBe('error')
  })
})

describe('the order', () => {
  const three = () => open({ files: ['a', 'b', 'c'].map((id) => saved(id)) })

  it('changes at once and is saved', async () => {
    const queue = three()
    const moved = queue.move('c', -1)
    expect(names(queue)).toEqual(['a.pdf', 'c.pdf', 'b.pdf'])
    expect(await moved).toEqual(OK)
    expect(actions.reorderWorkFiles.mock.calls).toEqual([[{ workId: WORK, orderedIds: ['a', 'c', 'b'] }]])
    expect(filesOf(queue.getSnapshot()).map(({ position }) => position)).toEqual([1, 2, 3])
  })

  it('goes back when the server refuses it', async () => {
    actions.reorderWorkFiles.mockResolvedValue(no('errors.forbidden'))
    const queue = three()
    expect(await queue.move('a', 1)).toEqual(no('errors.forbidden'))
    expect(names(queue)).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])

    actions.reorderWorkFiles.mockRejectedValue(new Error('Failed to fetch'))
    expect(await queue.move('a', 1)).toEqual(no('errors.generic'))
    expect(names(queue)).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
  })

  it('is the last one after several quick moves, one request after the other', async () => {
    const first = Promise.withResolvers<ActionResult>()
    actions.reorderWorkFiles.mockReturnValueOnce(first.promise)
    const queue = three()
    void queue.move('a', 1)
    void queue.move('a', 1)
    await settle()
    expect(names(queue)).toEqual(['b.pdf', 'c.pdf', 'a.pdf'])
    expect(actions.reorderWorkFiles).toHaveBeenCalledTimes(1)
    first.resolve(OK)
    await settle()
    expect(actions.reorderWorkFiles.mock.calls.map(([input]) => input.orderedIds)).toEqual([
      ['b', 'a', 'c'],
      ['b', 'c', 'a'],
    ])
  })

  it('is saved after the last upload when a file was moved past one on its way', async () => {
    const queue = open()
    await add(queue, picked('a.pdf'), picked('b.pdf'))
    await queue.move(key(queue, 'b.pdf'), -1)
    expect(actions.reorderWorkFiles).not.toHaveBeenCalled()
    await answer(0)
    expect(actions.reorderWorkFiles).not.toHaveBeenCalled()
    await answer(1)
    expect(names(queue)).toEqual(['b.pdf', 'a.pdf'])
    expect(actions.reorderWorkFiles.mock.calls).toEqual([[{ workId: WORK, orderedIds: ['file-2', 'file-1'] }]])
  })

  it('stays as it is at both ends of the list', async () => {
    const queue = three()
    expect([await queue.move('a', -1), await queue.move('c', 1)]).toEqual([OK, OK])
    expect(actions.reorderWorkFiles).not.toHaveBeenCalled()
  })
})

describe('files that are in the work', () => {
  it('gets a new name when the server agrees, as the server writes it', async () => {
    const queue = open({ files: [saved('a')] })
    expect(await queue.rename('a', 'Итоги 12/2026')).toEqual(OK)
    expect(actions.renameWorkFile).toHaveBeenCalledWith({ fileId: 'a', fileName: 'Итоги 12/2026' })
    expect(names(queue)).toEqual(['Итоги 12-2026.pdf'])

    actions.renameWorkFile.mockResolvedValue(no('errors.forbidden'))
    expect(await queue.rename('a', 'Другое')).toEqual(no('errors.forbidden'))
    expect(names(queue)).toEqual(['Итоги 12-2026.pdf'])
  })

  it('leaves the list when the server has deleted it, and its bytes are free again', async () => {
    actions.removeWorkFile.mockResolvedValueOnce(no('errors.generic'))
    const queue = open({ files: [saved('a'), saved('b')], usedBytes: 10 })
    expect(await queue.remove('a', false)).toEqual(no('errors.generic'))
    expect(names(queue)).toEqual(['a.pdf', 'b.pdf'])
    expect(await queue.remove('a', false)).toEqual(OK)
    expect(names(queue)).toEqual(['b.pdf'])
    expect(queue.getSnapshot().usedBytes).toBe(5)
  })
})

describe('the cover', () => {
  const withPhoto = async () => {
    const queue = open()
    await add(queue, photo())
    await answer(0)
    return { queue, photoKey: key(queue, 'IMG_0412.jpg') }
  }

  it('is a picture of its own with at most 1280 px, made from the photo', async () => {
    const { queue, photoKey } = await withPhoto()
    const saving = queue.setCover(photoKey)
    expect(queue.getSnapshot()).toMatchObject({ hasCover: true, coverOf: photoKey, savingCover: true })
    expect(isBusy(queue.getSnapshot())).toBe(true)
    await settle()
    expect(compressImage).toHaveBeenLastCalledWith(FakeXhr.sent[0]!.body, 1280)
    await answer(1)
    expect(await saving).toEqual(OK)
    const { path } = FakeXhr.sent[1]!
    expect(path).toMatch(new RegExp(`^${WORK}/[0-9a-f-]{36}\\.jpg$`))
    expect(path).not.toBe(FakeXhr.sent[0]!.path)
    expect(actions.setWorkCover).toHaveBeenCalledWith({ workId: WORK, coverPath: path })
    expect(filesOf(queue.getSnapshot())).toHaveLength(1)
    expect(queue.getSnapshot()).toMatchObject({ hasCover: true, coverOf: photoKey, savingCover: false })

    expect(await queue.removeCover()).toEqual(OK)
    expect(actions.setWorkCover).toHaveBeenLastCalledWith({ workId: WORK, coverPath: null })
    expect(queue.getSnapshot()).toMatchObject({ hasCover: false, coverOf: null })
  })

  it('goes back when it cannot be saved, and its object goes away', async () => {
    const { queue, photoKey } = await withPhoto()
    actions.setWorkCover.mockResolvedValue(no('errors.forbidden'))
    const saving = queue.setCover(photoKey)
    await settle()
    await answer(1)
    expect(await saving).toEqual(no('errors.forbidden'))
    expect(queue.getSnapshot()).toMatchObject({ hasCover: false, coverOf: null, savingCover: false })
    expect(removed()).toEqual([FakeXhr.sent[1]!.path])

    const second = queue.setCover(photoKey)
    await settle()
    await answer(2, 400, { statusCode: '403' })
    expect(await second).toEqual(no('errors.forbidden'))
    expect(queue.getSnapshot()).toMatchObject({ hasCover: false, coverOf: null })
  })

  it('stays when it cannot be removed', async () => {
    actions.setWorkCover.mockRejectedValue(new Error('Failed to fetch'))
    const queue = open({ hasCover: true })
    expect(await queue.removeCover()).toEqual(no('errors.generic'))
    expect(queue.getSnapshot().hasCover).toBe(true)
  })

  it('is made from the stored photo when that came with an earlier visit', async () => {
    const stored = jpeg(900)
    const fetch = vi.fn(async () => ({ ok: true, blob: async () => stored }))
    vi.stubGlobal('fetch', fetch)
    actions.getWorkFileUrl.mockResolvedValue({ ok: true, data: { url: 'https://storage.test/signed' } })
    const queue = open({ files: [saved('old', { name: 'old.jpg', kind: 'image' })] })
    const saving = queue.setCover('old')
    await settle()
    expect(actions.getWorkFileUrl).toHaveBeenCalledWith({ workId: WORK, fileId: 'old', download: false })
    expect(fetch).toHaveBeenCalledWith('https://storage.test/signed')
    expect(compressImage).toHaveBeenCalledWith(stored, 1280)
    await answer(0)
    expect(await saving).toEqual(OK)
  })
})

// R3: the cover is a picture of its own and does not disappear with its photo by itself
describe('the cover of a photo that is deleted', () => {
  const picture = (id: string, more: Partial<EditableFile> = {}) =>
    saved(id, { name: `${id}.jpg`, kind: 'image', ...more })
  /** `photo` is the cover: its upload is `sent[1]`, or nothing was answered yet */
  const withCover = async (start: Partial<Start> = {}, { ready = true } = {}) => {
    const queue = open(start)
    await add(queue, photo('photo.png'))
    await answer(0)
    const photoKey = key(queue, 'photo.jpg')
    const saving = queue.setCover(photoKey)
    await settle()
    if (ready) {
      await answer(1)
      await saving
    }
    return { queue, photoKey, saving }
  }
  const covers = () => actions.setWorkCover.mock.calls.map(([{ coverPath }]) => coverPath)
  const fate = (queue: Queue, name: string) => {
    const state = queue.getSnapshot()
    return coverWithout(
      state,
      state.items.find((item) => item.name === name)!,
    )
  }

  it('is known when it was made during this visit', async () => {
    const { queue } = await withCover({ files: [picture('old'), saved('doc')] })
    expect(fate(queue, 'photo.jpg')).toBe('goes') // also when other pictures stay
    expect(fate(queue, 'old.jpg')).toBeNull()
    expect(fate(queue, 'doc.pdf')).toBeNull()
  })

  it('goes with the last picture, and is a question when others stay, if it is older', async () => {
    const last = open({ files: [picture('a'), saved('doc')], hasCover: true })
    expect(fate(last, 'a.jpg')).toBe('goes')
    expect(fate(last, 'doc.pdf')).toBeNull()
    await add(last, photo('b.png'))
    expect(fate(last, 'a.jpg')).toBe('goes') // the other one is not in the work yet
    await answer(0)
    expect(fate(last, 'a.jpg')).toBe('asks')
    expect(fate(open({ files: [picture('a')] }), 'a.jpg')).toBeNull()
  })

  it('is taken away right after it', async () => {
    const { queue, photoKey } = await withCover()
    const calls: string[] = []
    actions.removeWorkFile.mockImplementation(async () => (calls.push('file'), OK))
    actions.setWorkCover.mockImplementation(async ({ coverPath }) => (calls.push(`cover ${coverPath}`), OK))
    expect(await queue.remove(photoKey, true)).toEqual(OK)
    expect(calls).toEqual(['file', 'cover null'])
    expect(queue.getSnapshot()).toMatchObject({ items: [], hasCover: false, coverOf: null, savingCover: false })
  })

  it('stays when that was the answer, or when the server keeps the photo', async () => {
    const queue = open({ files: [picture('a'), picture('b')], hasCover: true })
    actions.removeWorkFile.mockResolvedValueOnce(no('errors.forbidden'))
    expect(await queue.remove('a', true)).toEqual(no('errors.forbidden'))
    expect(await queue.remove('a', false)).toEqual(OK)
    expect(names(queue)).toEqual(['b.jpg'])
    expect(queue.getSnapshot().hasCover).toBe(true)
    expect(covers()).toEqual([])
  })

  it('is what is left when only the photo could be deleted, and can be tried again', async () => {
    const { queue, photoKey } = await withCover()
    actions.setWorkCover.mockRejectedValueOnce(new Error('Failed to fetch'))
    expect(await queue.remove(photoKey, true)).toEqual(no('projects.files.coverLeft'))
    // `coverOf` is empty: the list has no row any more that could say it
    expect(queue.getSnapshot()).toMatchObject({ items: [], hasCover: true, coverOf: null, savingCover: false })
    expect(await queue.removeCover()).toEqual(OK)
    expect(queue.getSnapshot().hasCover).toBe(false)
  })

  it('is waited for when it is still being made', async () => {
    const { queue, photoKey, saving } = await withCover({}, { ready: false })
    const removing = queue.remove(photoKey, true)
    await settle()
    expect(actions.removeWorkFile).toHaveBeenCalledWith({ fileId: 'file-1' })
    expect(covers()).toEqual([])
    await answer(1)
    await Promise.all([saving, removing])
    expect(await removing).toEqual(OK)
    expect(covers()).toEqual([FakeXhr.sent[1]!.path, null])
    expect(queue.getSnapshot()).toMatchObject({ hasCover: false, coverOf: null, savingCover: false })
  })

  it('is not taken away when it is the one of another photo after all', async () => {
    const { queue, photoKey } = await withCover({ files: [picture('b')] })
    vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => jpeg() }))
    actions.getWorkFileUrl.mockResolvedValue({ ok: true, data: { url: 'https://storage.test/signed' } })
    const saving = queue.setCover('b')
    const removing = queue.remove('b', true)
    await settle()
    await answer(2, 400, { statusCode: '403' }) // the old cover is back
    expect(await saving).toEqual(no('errors.forbidden'))
    expect(await removing).toEqual(OK)
    expect(covers()).toEqual([FakeXhr.sent[1]!.path])
    expect(queue.getSnapshot()).toMatchObject({ hasCover: true, coverOf: photoKey })
  })

  it('is one of unknown origin when it comes back after its photo has gone', async () => {
    const { queue, photoKey } = await withCover({ files: [picture('b')] })
    vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => jpeg() }))
    actions.getWorkFileUrl.mockResolvedValue({ ok: true, data: { url: 'https://storage.test/signed' } })
    const saving = queue.setCover('b')
    expect(fate(queue, 'photo.jpg')).toBeNull()
    await queue.remove(photoKey, false)
    await settle()
    await answer(2, 400, { statusCode: '403' })
    expect(await saving).toEqual(no('errors.forbidden'))
    expect(queue.getSnapshot()).toMatchObject({ hasCover: true, coverOf: null, savingCover: false })
  })
})

describe.each([
  ['somebody has signed out in another tab', null],
  ['somebody else has signed in in another tab', { access_token: 'token-2', user: { id: 'dana' } }],
])('%s', (_, session) => {
  const GONE = { data: { session }, error: null }
  const signedOut = no('projects.builder.signedOut')

  it('says so in the row of a new file, and sends nothing', async () => {
    getSession.mockResolvedValue(GONE)
    const queue = open()
    await add(queue, picked('a.pdf'))
    expect(queue.getSnapshot().items).toMatchObject([{ name: 'a.pdf', state: 'error', error: signedOut.error }])
    expect(FakeXhr.sent).toEqual([])
  })

  it('also when it happens during the upload', async () => {
    const queue = open()
    await add(queue, picked('a.pdf'))
    getSession.mockResolvedValue(GONE)
    await answer(0)
    expect(queue.getSnapshot().items).toMatchObject([{ name: 'a.pdf', state: 'error', error: signedOut.error }])
    expect(actions.attachWorkFile).not.toHaveBeenCalled()
  })

  it('calls no action, which would lead to /login and away from what is typed', async () => {
    getSession.mockResolvedValue(GONE)
    const queue = open({ files: [saved('a', { kind: 'image' }), saved('b')], hasCover: true })
    expect(await queue.rename('a', 'Другое')).toEqual(signedOut)
    expect(await queue.move('a', 1)).toEqual(signedOut)
    expect(await queue.remove('a', true)).toEqual(signedOut)
    expect(await queue.removeCover()).toEqual(signedOut)
    expect(names(queue)).toEqual(['a.pdf', 'b.pdf'])
    for (const one of Object.values(actions)) expect(one).not.toHaveBeenCalled()
  })
})
