// The browser's side of Supabase for the upload tests: the test decides how every request ends.
import { vi } from 'vitest'

type Row = { data: { id: string } | null; error: { message: string } | null }

export class FakeXhr {
  static sent: FakeXhr[] = []
  /** The object part of the address: `<work>/<random>.<ext>` */
  path = ''
  method = ''
  headers: Record<string, string> = {}
  body: Blob | null = null
  status = 0
  responseText = ''
  over = false
  aborted = false
  upload: { onprogress: ((event: Partial<ProgressEvent>) => void) | null } = { onprogress: null }
  onloadend: (() => void) | null = null

  open(method: string, url: string) {
    this.method = method
    this.path = url.split('/storage/v1/object/work-files/')[1] ?? url
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }
  send(body: Blob) {
    this.body = body
    FakeXhr.sent.push(this)
  }
  abort() {
    if (this.over) return
    this.aborted = true
    this.answer(0)
  }

  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total })
  }
  /** 0 is a lost connection. Storage puts what it means into the body: `answer(400, { statusCode: '403' })`. */
  answer(status: number, body: object = {}) {
    this.over = true
    this.status = status
    this.responseText = JSON.stringify(body)
    this.onloadend?.()
  }
}

/** Whoever has the page open */
export const VIEWER = '20000000-0000-4000-a000-000000000001'
export const getSession = vi.fn()
export const removeObjects = vi.fn()
export const libraryUpload = vi.fn()
/** The row of an object, asked for by its path */
export const findRow = vi.fn<(path: string) => Promise<Row>>()

export const createClient = () => ({
  auth: { getSession },
  storage: { from: () => ({ remove: removeObjects, upload: libraryUpload }) },
  from: () => ({ select: () => ({ eq: (_: string, path: string) => ({ maybeSingle: () => findRow(path) }) }) }),
})

/** Signed in, Storage answers, no row exists yet. */
export function resetStorage() {
  FakeXhr.sent = []
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  const session = { access_token: 'token-1', user: { id: VIEWER } }
  getSession.mockReset().mockResolvedValue({ data: { session }, error: null })
  removeObjects.mockReset().mockResolvedValue({ data: [], error: null })
  libraryUpload.mockReset().mockResolvedValue({ data: {}, error: null })
  findRow.mockReset().mockResolvedValue({ data: null, error: null })
}

/** Lets everything that waits for an answer go on. */
export const settle = () => new Promise<void>((resolve) => setTimeout(resolve))
