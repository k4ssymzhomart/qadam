// A stand-in for Telegram: a server on this machine that writes down every call and answers what the test says. Nothing in
// these tests ever talks to the real Bot API.
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { inspect } from 'node:util'
import { Api, type Transformer } from 'grammy'
import type { Update } from 'grammy/types'
import { onTestFinished, vi } from 'vitest'
import { applyRules } from '@/features/telegram/api'

/** Has the form of a token, so that sending counts as switched on, and is none. */
export const FAKE_TOKEN = '42:FAKE_TOKEN_FOR_TESTS_ONLY_NOT_A_REAL_SECRET'
export const BOT_INFO = JSON.stringify({ id: 1, is_bot: true, first_name: 'Test', username: 'qadam_test_bot' })

export function withBot({ token = FAKE_TOKEN, info = BOT_INFO }: { token?: string; info?: string } = {}) {
  vi.stubEnv('TELEGRAM_BOT_TOKEN', token)
  vi.stubEnv('TELEGRAM_BOT_INFO', info)
}

export type Call = { method: string; payload: Record<string, unknown> }
/** `null`: the connection breaks before the answer. */
export type Reply =
  { ok: true; result?: unknown } | { ok: false; error_code: number; description: string; parameters?: object }
type Answer = (call: Call, index: number) => Reply | null | Promise<Reply | null>

const FINE: Reply = { ok: true, result: { message_id: 1 } }
export const refusal = (error_code: number, description: string, parameters?: object): Reply => ({
  ok: false,
  error_code,
  description,
  parameters,
})
/** What Telegram answers once the person has stopped the bot */
export const BLOCKED = refusal(403, 'Forbidden: bot was blocked by the user')

async function payloadOf(request: IncomingMessage): Promise<Call['payload']> {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  const type = request.headers['content-type'] ?? ''
  if (type.includes('json')) return JSON.parse(Buffer.concat(chunks).toString() || '{}')
  // A photo comes as a form: `reply_markup` is text there, and `photo` names the part with the file.
  const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': type } }).formData()
  return Object.fromEntries(
    [...form].map(([key, value]) => [
      key,
      typeof value === 'string' ? value : { file: value.name, size: value.size, bytes: () => value.arrayBuffer() },
    ]),
  )
}

/** Gives a client with the rules of the app that talks to a server of this test. */
export async function telegramServer(answer: Answer = () => FINE) {
  const calls: Call[] = []
  const server = createServer(async (request, response) => {
    const call = { method: request.url!.split('/').pop()!, payload: await payloadOf(request) }
    calls.push(call)
    const reply = await answer(call, calls.length - 1)
    if (!reply) return void request.socket.destroy()
    response.writeHead(reply.ok ? 200 : reply.error_code, { 'content-type': 'application/json' })
    response.end(JSON.stringify(reply.ok ? { ok: true, result: reply.result ?? true } : reply))
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  const close = () => new Promise<void>((done) => server.close(() => done()).closeAllConnections())
  onTestFinished(close)
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const api = new Api(FAKE_TOKEN, { apiRoot: url, timeoutSeconds: 5 })
  applyRules(api, { attempts: 3, seconds: 10 })
  return { url, api, calls, close }
}

/** Takes the calls of a client before they become requests. */
export function record(api: Pick<Api, 'config'>, answer: Answer = () => FINE): Call[] {
  const calls: Call[] = []
  const recorder: Transformer = async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> })
    return (await answer(calls.at(-1)!, calls.length - 1)) as never
  }
  api.config.use(recorder)
  return calls
}

type From = { id?: number; language_code?: string; username?: string }
let updateId = 1
/** What Telegram sends for a message to the bot */
export function message(text: string, from: From = {}, chat: { id?: number; type?: 'private' | 'group' } = {}): Update {
  const id = from.id ?? 700
  const command = /^\/\w+(@\w+)?/.exec(text)
  return {
    update_id: updateId++,
    message: {
      message_id: updateId,
      date: 1_800_000_000,
      from: { id, is_bot: false, first_name: 'Privatename', last_name: 'Privatesurname', ...from },
      chat: { id: chat.id ?? id, type: chat.type ?? 'private', first_name: 'Privatename' },
      text,
      ...(command && { entities: [{ type: 'bot_command', offset: 0, length: command[0].length }] }),
    },
  } as unknown as Update
}

/** Everything that this test writes into the log, as one text */
export function logs(): () => string {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => {}),
  )
  onTestFinished(() => spies.forEach((spy) => spy.mockRestore()))
  return () =>
    inspect(
      spies.flatMap((spy) => spy.mock.calls),
      { depth: 12, maxStringLength: null, showHidden: true },
    )
}
