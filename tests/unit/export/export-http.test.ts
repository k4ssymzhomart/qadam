// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { check, exportError, ExportRefused, exportResponse, fileInfo, readFormat, readId } from '@/features/export/http'

const at = (query: string) => new Request(`https://example.test/api/export/portfolio${query}`)
const refusal = (run: () => unknown) => {
  try {
    run()
  } catch (error) {
    if (error instanceof ExportRefused) return [error.status, error.key]
    throw error
  }
  return null
}

describe('a file', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-13T20:00:00Z') }))
  afterEach(() => vi.useRealTimers())

  it('has a neutral ASCII name and the encoded name of its language, with the day in Almaty', async () => {
    const response = exportResponse(new Uint8Array([1, 2, 3]), fileInfo('portfolio', 'Портфолио', 'pdf'))
    const header = response.headers.get('Content-Disposition')!
    expect(header).toBe(
      `attachment; filename="qadam-portfolio-2026-12-14.pdf"; filename*=UTF-8''%D0%9F%D0%BE%D1%80%D1%82%D1%84%D0%BE%D0%BB%D0%B8%D0%BE-2026-12-14.pdf`,
    )
    expect(decodeURIComponent(header.split("UTF-8''")[1]!)).toBe('Портфолио-2026-12-14.pdf')
    expect(response.headers.get('Content-Type')).toBe('application/pdf')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
  })

  it('encodes what would end the name early', () => {
    const { headers } = exportResponse('', { contentType: 'text/csv', asciiName: 'a.csv', utf8Name: `Қ'(1)*;".csv` })
    expect(headers.get('Content-Disposition')).toBe(
      `attachment; filename="a.csv"; filename*=UTF-8''%D2%9A%27%281%29%2A%3B%22.csv`,
    )
  })

  it.each([
    ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['csv', 'text/csv; charset=utf-8'],
  ] as const)('says that it is %s', (format, type) => {
    expect(fileInfo('shortlist', 'Шортлист', format)).toEqual({
      contentType: type,
      asciiName: `qadam-shortlist-2026-12-14.${format}`,
      utf8Name: `Шортлист-2026-12-14.${format}`,
    })
  })

  it('is kept by no cache and no search engine, and neither is a refusal', async () => {
    const no = exportError(403, 'forbidden')
    expect([no.status, await no.json()]).toEqual([403, { error: 'errors.forbidden' }])
    expect(no.headers.get('Content-Disposition')).toBeNull()
    for (const { headers } of [no, exportResponse('', fileInfo('participants', 'Участники', 'csv'))]) {
      expect(headers.get('Cache-Control')).toBe('private, no-store')
      expect(headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    }
  })
})

describe('what a route is asked for', () => {
  it('takes one of its own formats and nothing else', () => {
    expect(readFormat(at('?format=xlsx'), ['pdf', 'xlsx'])).toBe('xlsx')
    for (const query of ['', '?format=', '?format=csv', '?format=PDF', '?format=toString', '?Format=pdf'])
      expect(
        refusal(() => readFormat(at(query), ['pdf', 'xlsx'])),
        query,
      ).toEqual([400, 'invalid_input'])
  })

  it('takes a UUID for an id', () => {
    const id = '20000000-0000-4000-a000-000000000003'
    expect(readId(id)).toBe(id)
    for (const wrong of ['', 'nope', `${id}0`, `${id},id.neq.x`])
      expect(refusal(() => readId(wrong))).toEqual([400, 'invalid_input'])
  })
})

describe('an answer of the database', () => {
  it.each([
    ['not_authenticated', '42501', 401],
    ['forbidden', '42501', 403],
    ['student_not_found', 'P0002', 404],
    ['rate_limited', 'PT429', 429],
  ])('%s keeps its words', (message, code, status) => {
    expect(refusal(() => check('student', { code, message }))).toEqual([status, message])
  })

  it('hides anything else, and logs the code alone', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(refusal(() => check('student', { code: '42P01', message: 'relation "Сейткали" does not exist' }))).toEqual([
      500,
      'load',
    ])
    expect(log.mock.calls).toEqual([[{ scope: 'export.student', code: '42P01' }]])
    expect(refusal(() => check('student', null))).toBeNull()
    log.mockRestore()
  })
})
