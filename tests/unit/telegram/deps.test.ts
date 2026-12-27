// @vitest-environment node
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { productionDeps } from '@/features/telegram/deps'
import { mockDb, refused } from '../teams/mock-db'
import { logs } from './telegram'

// The bot's way into the database. The functions behind it are covered by pgTAP (700), the whole way by the trials of P7.
const { client, track } = vi.hoisted(() => ({ client: { current: undefined as unknown }, track: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => client.current }))
vi.mock('@/features/analytics/track', () => ({ track }))

const token = 'Abc123_-Abc123_-Abc123_-Abc123_-'
const start = { token, telegramUserId: 700, chatId: 700, username: 'aru' }
let db: ReturnType<typeof mockDb>
beforeEach(() => {
  db = mockDb()
  const { from, rpc } = db.client
  client.current = { rpc, from: (table: string) => ((chain) => Object.assign(chain, { gt: chain.gte }))(from(table)) }
  track.mockReset()
})

describe('the coupon of /start', () => {
  const coupons = [{ token: 'newest' }, { token: 'asked-for' }]
  it('is found without its token in the address of the question', async () => {
    db.answer.mockReturnValue({ data: coupons })
    expect(await productionDeps().couponDetails('u1', 'asked-for')).toBe(coupons[1])
    expect(await productionDeps().couponDetails('u1', 'of-somebody-else')).toBeNull()
    expect(db.queries.map((query) => query.filters)).toEqual([{ user_id: 'u1' }, { user_id: 'u1' }])
  })
  it('an unanswered question is an error, and the log has its code only', async () => {
    const lines = logs()
    db.answer.mockReturnValue(refused('no', '57014'))
    await expect(productionDeps().couponDetails('u1', 'asked-for')).rejects.toThrow('telegram: coupon')
    expect(lines()).not.toContain('asked-for')
  })
})

describe('the link', () => {
  it('is made by the database', async () => {
    db.rpc.mockReturnValue({ data: 'u1' })
    expect(await productionDeps().consumeLinkToken(start)).toEqual({ userId: 'u1' })
    expect(db.rpc).toHaveBeenCalledWith('consume_telegram_link_token', {
      p_token: token,
      p_telegram_user_id: 700,
      p_chat_id: 700,
      p_username: 'aru',
    })
    expect(db.queries).toEqual([])
  })
  it('used by the same Telegram a moment ago: still linked, said as `again`', async () => {
    db.rpc.mockReturnValue(refused('token_invalid'))
    db.answer.mockReturnValue({ data: { user_id: 'u1' } })
    expect(await productionDeps().consumeLinkToken(start)).toEqual({ userId: 'u1', again: true })
    expect(db.queries[0]).toMatchObject({
      table: 'telegram_link_tokens',
      op: 'select',
      filters: { token_hash: createHash('sha256').update(token).digest('hex'), consumed_by_telegram_user_id: 700 },
    })
    const freshAfter = Date.parse(db.queries[0]!.filters['expires_at>'] as string)
    expect(Math.abs(freshAfter - Date.now())).toBeLessThan(5_000)
  })
  it('used by somebody else, too old, unknown: refused', async () => {
    db.rpc.mockReturnValue(refused('token_invalid'))
    expect(await productionDeps().consumeLinkToken(start)).toEqual({ refused: 'token_invalid' })
  })
  it('this Telegram belongs to another account: refused without a second look', async () => {
    db.rpc.mockReturnValue(refused('telegram_already_linked'))
    expect(await productionDeps().consumeLinkToken(start)).toEqual({ refused: 'telegram_already_linked' })
    expect(db.queries).toEqual([])
  })
  it('anything else is a failure whose log holds the code only', async () => {
    const log = logs()
    db.rpc.mockReturnValue(refused(`no such function (${token})`, '42883'))
    await expect(productionDeps().consumeLinkToken(start)).rejects.toThrow(/^telegram: link$/)
    expect(log()).toContain('42883')
    expect(log()).not.toContain(token)
  })
})

describe('the person', () => {
  const person = { user_id: 'u1' }
  it('is found by the id of Telegram', async () => {
    db.rpc.mockReturnValue({ data: person })
    expect(await productionDeps().userContext(700)).toEqual(person)
    expect(db.rpc).toHaveBeenCalledWith('telegram_user_context', { p_telegram_user_id: 700 })
    expect(db.queries).toEqual([])
  })
  it('who stopped the bot and writes again is welcome again', async () => {
    db.rpc.mockReturnValueOnce({ data: null }).mockReturnValueOnce({ data: person })
    db.answer.mockReturnValue({ data: [{ user_id: 'u1' }] })
    expect(await productionDeps().userContext(700)).toEqual(person)
    expect(db.writes()).toMatchObject([
      { table: 'telegram_links', values: { is_blocked: false }, filters: { telegram_user_id: 700, is_blocked: true } },
    ])
  })
  it('nobody: asked once', async () => {
    db.answer.mockReturnValue({ data: [] })
    expect(await productionDeps().userContext(700)).toBeNull()
    expect(db.rpc).toHaveBeenCalledOnce()
  })
  it('a database that does not answer is no «nobody»', async () => {
    logs()
    db.rpc.mockReturnValue(refused('x', '57014'))
    await expect(productionDeps().userContext(700)).rejects.toThrow('telegram: context')
  })
  it('is unlinked by the id of Telegram, and hears when that failed', async () => {
    logs()
    await productionDeps().unlink(700)
    expect(db.writes()).toMatchObject([{ table: 'telegram_links', op: 'delete', filters: { telegram_user_id: 700 } }])
    db.answer.mockReturnValue(refused('x', '57014'))
    await expect(productionDeps().unlink(700)).rejects.toThrow('telegram: unlink')
  })
  it('is counted without anything that names them', async () => {
    db.answer.mockReturnValue({ data: { role: 'student', school_id: 's1', grade: 9, locale: 'xx' } })
    await productionDeps().track('u1')
    expect(track).toHaveBeenCalledWith(
      'telegram_linked',
      {},
      { userId: 'u1', role: 'student', schoolId: 's1', grade: 9, locale: null },
    )
    expect(db.queries[0]!.columns).toBe('role, school_id, grade, locale')
  })
})

describe('the queued «Telegram связан», which the greeting replaces', () => {
  it('is taken before the greeting, and given up when that does not arrive', async () => {
    const deps = productionDeps()
    await deps.markLinkedNotificationSent('u1')
    await deps.markLinkedNotificationSent('u1', false)
    const row = { user_id: 'u1', kind: 'telegram.linked' }
    expect(db.writes()).toMatchObject([
      { values: { telegram_status: 'sent' }, filters: { ...row, telegram_status: 'pending' } },
      { values: { telegram_status: 'failed' }, filters: { ...row, telegram_status: 'sent' } },
    ])
  })
  it('a failure here keeps nobody from the greeting', async () => {
    const log = logs()
    db.answer.mockReturnValue(refused('x', '57014'))
    await expect(productionDeps().markLinkedNotificationSent('u1')).resolves.toBeUndefined()
    expect(log()).toContain('57014')
  })
})
