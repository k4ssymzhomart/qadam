import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

// The way of a file into the private bucket (P4 §5.4)
vi.mock('@/lib/supabase/client', () => ({ createClient }))
const { findUploaded, removeFromWork, uploadToWork } = await import('@/features/works/upload')

const path = '50000000-0000-4000-a000-000000000001/60000000-0000-4000-a000-000000000001.pdf'
const blob = new Blob(['%PDF-'], { type: 'application/pdf' })
const start = (more: Partial<Parameters<typeof uploadToWork>[0]> = {}) =>
  uploadToWork({ viewerId: VIEWER, path, blob, mime: 'application/pdf', ...more })
const request = async () => {
  await settle()
  return FakeXhr.sent.at(-1)!
}

beforeEach(resetStorage)
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('uploadToWork', () => {
  it('sends the bytes with the token of this moment, and nothing about the file or the person', async () => {
    const first = start()
    const xhr = await request()
    expect([xhr.method, xhr.path, xhr.body]).toEqual(['POST', path, blob])
    expect(Object.keys(xhr.headers).sort()).toEqual([
      'apikey',
      'authorization',
      'cache-control',
      'content-type',
      'x-upsert',
    ])
    expect(xhr.headers).toMatchObject({
      authorization: 'Bearer token-1',
      'content-type': 'application/pdf',
      'x-upsert': 'false',
    })
    xhr.answer(200)
    expect(await first).toEqual({ ok: true })

    const session = { access_token: 'token-2', user: { id: VIEWER } }
    getSession.mockResolvedValue({ data: { session }, error: null })
    void start()
    expect((await request()).headers.authorization).toBe('Bearer token-2')
  })

  it.each([
    [200, {}, { ok: true }],
    // Our own first attempt has arrived: nobody else draws the same random path
    [400, { statusCode: '409' }, { ok: true }],
    [400, { statusCode: '403' }, { ok: false, reason: 'forbidden' }],
    [401, {}, { ok: false, reason: 'forbidden' }],
    [400, { statusCode: '413' }, { ok: false, reason: 'too_big' }],
    [413, {}, { ok: false, reason: 'too_big' }],
    [400, { statusCode: '415' }, { ok: false, reason: 'failed' }],
    [400, {}, { ok: false, reason: 'failed' }],
  ])('reads what Storage means: %i %o', async (status, body, result) => {
    const upload = start()
    ;(await request()).answer(status, body)
    expect(await upload).toEqual(result)
    expect(libraryUpload).not.toHaveBeenCalled()
  })

  it('does not begin without a session, and knows a lost connection from a lost sign-in', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null })
    expect(await start()).toEqual({ ok: false, reason: 'signed_out' })
    getSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError('offline', 0) })
    expect(await start()).toEqual({ ok: false, reason: 'network' })
    const session = { access_token: 'token-2', user: { id: 'dana' } } // the next one on a shared phone (N9)
    getSession.mockResolvedValue({ data: { session }, error: null })
    expect(await start()).toEqual({ ok: false, reason: 'signed_out' })
    expect(FakeXhr.sent).toEqual([])
  })

  it('reports whole per cents, and only when the size is known', async () => {
    const onProgress = vi.fn()
    void start({ onProgress })
    const xhr = await request()
    xhr.progress(1, 3)
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 5 })
    expect(onProgress.mock.calls).toEqual([[33]])
  })

  it('stops the request at once when it is cancelled', async () => {
    const stop = new AbortController()
    const upload = start({ signal: stop.signal })
    const xhr = await request()
    stop.abort()
    expect(xhr.aborted).toBe(true)
    expect(await upload).toEqual({ ok: false, reason: 'aborted' })

    expect(await start({ signal: stop.signal })).toEqual({ ok: false, reason: 'aborted' })
    expect(FakeXhr.sent).toHaveLength(1)
  })

  it('tries the library once when the request fails although there is a connection', async () => {
    const onProgress = vi.fn()
    const upload = start({ blob: new File(['%PDF-'], 'Имя Фамилия.pdf', { type: 'application/pdf' }), onProgress })
    ;(await request()).answer(0)
    expect(await upload).toEqual({ ok: true })
    const [sentPath, body, options] = libraryUpload.mock.calls[0]!
    expect([sentPath, options]).toEqual([path, { contentType: 'application/pdf', upsert: false }])
    expect(body).not.toBeInstanceOf(File) // the library would send its name
    expect(onProgress.mock.calls).toEqual([[null]])

    libraryUpload.mockResolvedValue({ data: null, error: { statusCode: '403' } })
    const second = start()
    ;(await request()).answer(503)
    expect(await second).toEqual({ ok: false, reason: 'forbidden' })
  })

  it('says so when the connection is gone', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const upload = start()
    ;(await request()).answer(0)
    expect(await upload).toEqual({ ok: false, reason: 'network' })
    expect(libraryUpload).not.toHaveBeenCalled()
  })

  it('takes away what the library still delivers after a cancel', async () => {
    const late = Promise.withResolvers<object>()
    libraryUpload.mockReturnValue(late.promise)
    const stop = new AbortController()
    const upload = start({ signal: stop.signal })
    ;(await request()).answer(0)
    await settle()
    stop.abort()
    expect(await upload).toEqual({ ok: false, reason: 'aborted' })
    expect(removeObjects).not.toHaveBeenCalled()
    late.resolve({ data: {}, error: null })
    await settle()
    expect(removeObjects).toHaveBeenCalledWith([path])
  })

  it('gives up a request that has stood still for a minute', async () => {
    vi.useFakeTimers()
    const upload = start()
    await vi.advanceTimersByTimeAsync(50_000)
    const xhr = FakeXhr.sent[0]!
    xhr.progress(1, 2)
    await vi.advanceTimersByTimeAsync(50_000)
    expect(xhr.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(xhr.aborted).toBe(true)
    expect(await upload).toEqual({ ok: false, reason: 'network' })
  })
})

describe('what an upload leaves behind', () => {
  it('finds the row of an object, and knows «no row» from «no answer»', async () => {
    findRow.mockResolvedValueOnce({ data: { id: 'file-1' }, error: null })
    expect(await findUploaded(path)).toBe('file-1')
    expect(findRow).toHaveBeenCalledWith(path)
    expect(await findUploaded(path)).toBeNull()
    findRow.mockResolvedValueOnce({ data: null, error: { message: 'offline' } })
    expect(await findUploaded(path)).toBeUndefined()
  })

  it('never fails when objects are taken away', async () => {
    await removeFromWork([])
    expect(removeObjects).not.toHaveBeenCalled()
    removeObjects.mockRejectedValue(new Error('offline'))
    await expect(removeFromWork([path])).resolves.toBeUndefined()
  })
})
