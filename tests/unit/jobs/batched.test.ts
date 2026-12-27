// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { batchedMessage, FOR_STUDENTS, sendBatchedRows, type BatchedRow } from '@/features/jobs/batched'
import type { Db } from '@/features/jobs/job'
import { wants, type Reader } from '@/features/jobs/readers'
import { translatorsFor } from '@/features/notifications/translators'

const now = new Date('2026-12-26T13:00:00Z')
const ru = translatorsFor('ru')
const row = (
  kind: string,
  payload: unknown = {},
  link = '/x',
  user_id = 'dana',
  id = `${user_id}-${kind}`,
): BatchedRow => ({ id, user_id, kind, payload, link }) as BatchedRow
const action = (id: string, user_id = 'dana', starts_at = '2026-12-28T05:00:00Z') =>
  row('initiative.new', { initiative_id: id, title: id, starts_at }, `/volunteer/${id}`, user_id, `${user_id}-${id}`)
const team = row('team.recruiting', { team_id: 't', team: 'EcoBot', role: 'designer' }, '/teams/t')

describe('«Для тебя»', () => {
  it('counts what is new and opens the only one of it', () => {
    const { text, button } = batchedMessage([action('park')], true, ru)
    expect(text).toBe('Для тебя: 1 новая акция или команда.')
    expect(button.text).toBe('Открыть')
    expect(new URL(button.url).pathname).toBe('/volunteer/park')
    expect(new URL(button.url).search).toBe('?src=tg&nk=initiative.new')
  })

  it('opens the feed when there are several', () => {
    const { text, button } = batchedMessage([action('park'), action('school'), team], true, ru)
    expect(text).toBe('Для тебя: 3 новые акции и команды.')
    expect(new URL(button.url).pathname).toBe('/volunteer')
    expect(new URL(button.url).searchParams.get('nk')).toBe('merged')
  })

  it('calls a hackathon by its name', () => {
    const hackathon = row('hackathon.registration_open', { title: 'Хакатон школы' }, '/hackathons/h')
    const { text, button } = batchedMessage([hackathon], true, ru)
    expect(text).toBe('Открыта регистрация на хакатон «Хакатон школы».')
    expect(new URL(button.url).pathname).toBe('/hackathons/h')
  })
})

describe('the summary for the deputies', () => {
  const members = (count: number) => row('membership.requested', { count }, '/teacher/school?view=students')

  it('is the row itself, with the number of today', () => {
    const { text, button } = batchedMessage([members(3), members(5)], false, ru)
    expect(text).toBe('Ученики ждут подтверждения школы: 3.')
    expect(new URL(button.url).pathname + new URL(button.url).search).toBe(
      '/teacher/school?view=students&src=tg&nk=membership.requested',
    )
  })

  it('says both in one message', () => {
    const { text } = batchedMessage([members(3), row('consent.requested', { count: 1 })], false, ru)
    expect(text.split('\n').slice(1)).toEqual([
      '• Ученики ждут подтверждения школы: 3.',
      '• Просят отметить согласие родителей: 1.',
    ])
  })
})

it('reads the settings as the database does', () => {
  const wanted = (prefs: unknown) => wants({ prefs }, 'team.recruiting')
  expect(
    [null, {}, { telegram: true, telegram_muted: [] }, { telegram_muted: ['initiative.new'] }].map(wanted),
  ).toEqual([true, true, true, true])
  expect(
    [{ telegram: false }, { telegram: 'false' }, { telegram: true, telegram_muted: ['team.recruiting'] }].map(wanted),
  ).toEqual([false, false, false])
})

// The whole way ------------------------------------------------------------------------------------------------

const { readers, open } = vi.hoisted(() => ({
  readers: { list: [] as unknown[] },
  /** What a student could take part in now: the ids of actions and hackathons, and the teams with a free place */
  open: { actions: [] as string[], hackathons: [] as string[], calls: [] as unknown[] },
}))
vi.mock('@/features/jobs/open-to', () => ({
  readActions: async () => () => open.actions.map((id) => ({ id })),
  readHackathons: async () => open.hackathons.map((id) => ({ id })),
}))
vi.mock('@/features/jobs/recruiting', async (original) => ({
  ...(await original<typeof import('@/features/jobs/recruiting')>()),
  readCalls: async () => open.calls,
}))
vi.mock('@/features/jobs/readers', async (original) => ({
  ...(await original<typeof import('@/features/jobs/readers')>()),
  readReaders: async () => readers.list,
}))
const reader = (id: string, chatId: number, more: Partial<Reader> = {}) => ({
  id,
  chatId,
  role: 'student',
  locale: 'ru',
  schoolId: 'binom',
  isMember: true,
  skills: ['Figma'],
  prefs: {},
  ...more,
})

/** The rows of `notifications`, with their state */
function fakeDb(rows: BatchedRow[]) {
  const status = new Map(rows.map(({ id }) => [id, 'pending']))
  const blocked: string[] = []
  const update = (values: { telegram_status?: string; is_blocked?: boolean }) => {
    let ids: string[] = []
    let from: string | null = null
    const chain = {
      in: (_: string, wanted: string[]) => ((ids = wanted), chain),
      eq: (column: string, value: string) => {
        if (column === 'telegram_status') from = value
        if (column === 'user_id') blocked.push(value)
        return chain
      },
      select: () => chain,
      // As in Postgres, the condition is checked in the moment of the change.
      then: (done: (answer: unknown) => unknown) => {
        const changed = ids.filter((id) => from === null || status.get(id) === from)
        if (values.telegram_status) for (const id of changed) status.set(id, values.telegram_status)
        return Promise.resolve({ data: changed.map((id) => ({ id })), error: null }).then(done)
      },
    }
    return chain
  }
  const select = () => {
    const chain = {
      in: (_: string, kinds: string[]) => ((chain.kinds = kinds), chain),
      eq: () => chain,
      gte: () => chain,
      order: () => chain,
      range: async () => ({
        data: rows.filter((one) => chain.kinds.includes(one.kind) && status.get(one.id) === 'pending'),
        error: null,
      }),
      kinds: [] as string[],
    }
    return chain
  }
  return { db: { from: () => ({ select, update }) } as unknown as Db, status, blocked }
}
const { GrammyError } = await import('grammy')
const refusal = (code: number) =>
  new GrammyError('no', { ok: false, error_code: code, description: 'no' }, 'sendMessage', {})
const bot = () => ({ sendMessage: vi.fn<(...message: unknown[]) => Promise<unknown>>(async () => ({})) })
const KINDS = ['initiative.new', 'team.recruiting']

describe('the daily batch', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  beforeEach(() => {
    open.actions = ['a', 'b']
    open.hackathons = []
    open.calls = []
  })

  it('writes once to each, and only to who wants it', async () => {
    readers.list = [
      reader('dana', 1),
      reader('timur', 2, { prefs: { telegram_muted: ['initiative.new'] } }),
      reader('nobody', 3),
    ]
    const { db, status } = fakeDb([action('a'), action('b'), action('a', 'timur'), action('a', 'unlinked')])
    const api = bot()
    const job = () => ({ db, api: api as never, now, digested: new Set<string>() })
    expect(await sendBatchedRows(job(), KINDS)).toBe(1)
    expect(await sendBatchedRows(job(), KINDS)).toBe(0)
    expect(api.sendMessage.mock.calls.map(([chat, text]) => [chat, text])).toEqual([
      [1, 'Для тебя: 2 новые акции и команды.'],
    ])
    expect(Object.fromEntries(status)).toEqual({
      'dana-a': 'sent',
      'dana-b': 'sent',
      'timur-a': 'pending',
      'unlinked-a': 'pending',
    })
  })

  it('writes nothing twice when two run at once', async () => {
    readers.list = [reader('dana', 1), reader('timur', 2)]
    const { db } = fakeDb([action('a'), action('a', 'timur')])
    const api = bot()
    const job = { db, api: api as never, now, digested: new Set<string>() }
    await Promise.all([sendBatchedRows(job, KINDS), sendBatchedRows(job, KINDS)])
    expect(api.sendMessage.mock.calls.map(([chat]) => chat).sort()).toEqual([1, 2])
  })

  // docs/01 §10.1 rule 4: one message a day that a student has not asked for
  it('writes to a student once in a tick, whatever has come since, and leaves out who has had the digest', async () => {
    readers.list = [reader('dana', 1), reader('timur', 2)]
    const rows = [action('a'), action('a', 'timur')]
    const { db, status } = fakeDb(rows)
    const api = bot()
    const job = { db, api: api as never, now, digested: new Set(['timur']) }
    expect(await sendBatchedRows(job, KINDS)).toBe(1)
    rows.push(action('b'))
    status.set('dana-b', 'pending')
    expect(await sendBatchedRows(job, KINDS)).toBe(0)
    expect(api.sendMessage.mock.calls.map(([chat]) => chat)).toEqual([1])
    expect(Object.fromEntries(status)).toEqual({ 'dana-a': 'sent', 'timur-a': 'pending', 'dana-b': 'pending' })
  })

  it('does not count the deputies’ summary against their digest', async () => {
    readers.list = [reader('zavuch', 1, { role: 'school_admin' })]
    const { db } = fakeDb([row('membership.requested', { count: 3 }, '/teacher/school', 'zavuch')])
    const job = { db, api: bot() as never, now, digested: new Set(['zavuch']) }
    expect(await sendBatchedRows(job, ['membership.requested'])).toBe(1)
    const before = new Set<string>()
    await sendBatchedRows(
      { ...job, db: fakeDb([row('consent.requested', { count: 1 }, '/x', 'zavuch')]).db, digested: before },
      ['consent.requested'],
    )
    expect([...before]).toEqual([])
  })

  it('says nothing about what is cancelled, closed or taken by now, and leaves those rows alone', async () => {
    readers.list = [reader('dana', 1), reader('timur', 2, { skills: [] })]
    const hackathon = (id: string) => row('hackathon.registration_open', { title: id }, `/hackathons/${id}`, 'dana', id)
    const place = (id: string, who = 'dana') =>
      row('team.recruiting', { team: id }, `/teams/${id}`, who, `${who}-${id}`)
    const call = { schoolId: 'binom', titles: ['designer'], involved: new Set<string>() }
    open.actions = ['open']
    open.hackathons = ['runs']
    open.calls = [
      { ...call, id: 'free' },
      { ...call, id: 'joined', involved: new Set(['dana']) },
    ]
    const { db, status } = fakeDb([
      ...[action('open'), action('cancelled'), hackathon('runs'), hackathon('closed')],
      ...[place('free'), place('joined'), place('full'), place('free', 'timur')],
    ])
    const api = bot()
    const job = { db, api: api as never, now, digested: new Set<string>() }
    expect(await sendBatchedRows(job, FOR_STUDENTS)).toBe(1)
    expect(api.sendMessage.mock.calls.map(([chat, text]) => [chat, text])).toEqual([
      [1, 'Для тебя: 3 новые акции и команды.'],
    ])
    expect([...status].filter(([, state]) => state === 'sent').map(([id]) => id)).toEqual([
      'dana-open',
      'runs',
      'dana-free',
    ])
    expect([...status.values()].filter((state) => state === 'pending')).toHaveLength(5)
  })

  it('claims nothing without a bot', async () => {
    readers.list = [reader('dana', 1)]
    const { db, status } = fakeDb([action('a')])
    expect(await sendBatchedRows({ db, api: null, now, digested: new Set() }, KINDS)).toBe(0)
    expect(status.get('dana-a')).toBe('pending')
  })

  it('remembers who has blocked the bot and goes on', async () => {
    readers.list = [reader('dana', 1), reader('timur', 2)]
    const { db, status, blocked } = fakeDb([action('a'), action('a', 'timur')])
    const api = bot()
    api.sendMessage.mockRejectedValueOnce(refusal(403))
    expect(await sendBatchedRows({ db, api: api as never, now, digested: new Set() }, KINDS)).toBe(1)
    expect(blocked).toEqual(['dana'])
    expect(Object.fromEntries(status)).toEqual({ 'dana-a': 'failed', 'timur-a': 'sent' })
  })

  it('stops when Telegram asks for a longer pause, and keeps every row for the next run', async () => {
    readers.list = [reader('dana', 1), reader('timur', 2)]
    const { db, status } = fakeDb([action('a'), action('a', 'timur')])
    const api = bot()
    api.sendMessage.mockRejectedValueOnce(refusal(429))
    await expect(sendBatchedRows({ db, api: api as never, now, digested: new Set() }, KINDS)).rejects.toThrow('batched')
    expect(api.sendMessage).toHaveBeenCalledOnce()
    expect([...status.values()]).toEqual(['pending', 'pending'])
  })
})
