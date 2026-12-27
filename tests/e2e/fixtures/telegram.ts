// Telegram as this app meets it (P7 §9.3), on the local stack only: people who write to the bot, what a browser finds behind a
// link to it, and what waits there for somebody. No call leaves this machine: the bot of playwright.config.ts exists nowhere,
// with its token the server sends nothing, and a page of this file stands in for t.me. The rows go with their people.
import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test'
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { randomInt } from 'node:crypto'
import { clientFor, service, type TestUser } from './users'

type Person = Pick<TestUser, 'id'>

async function must<T>(answer: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  const { data, error } = await answer
  if (error) throw error
  return data
}

// The bot ----------------------------------------------------------------------------------------------------------

export const BOT = 'https://t.me/qadam_e2e_bot'
/** Opens the chat with «Start»: 32 characters that nobody can guess */
export const START_LINK = /^https:\/\/t\.me\/qadam_e2e_bot\?start=[A-Za-z0-9_-]{32}$/
const WEBHOOK = '/api/telegram/webhook'
const SECRET = 'e2e-secret' // playwright.config.ts

/** A server without the variables of the bot has no webhook and shows nothing of Telegram, so there is nothing to test. */
export async function needsBot(request: APIRequestContext) {
  const { status } = await callWebhook(request, {}, null)
  test.skip(status === 404, 'this server has no bot: it runs without the TELEGRAM_* variables of playwright.config.ts')
}

/** Knocks at the webhook, by default as Telegram does; `null` sends no secret at all. */
export async function callWebhook(request: APIRequestContext, update: object, secret: string | null = SECRET) {
  const headers = secret === null ? undefined : { 'x-telegram-bot-api-secret-token': secret }
  const answer = await request.post(WEBHOOK, { data: update, headers })
  return { status: answer.status() }
}

/** Nobody gets to t.me: a page of this test stands there. Gives every address that this browser was sent to. */
export async function standInForTelegram(context: BrowserContext): Promise<string[]> {
  const visits: string[] = []
  await context.route('https://t.me/**', (route) => {
    visits.push(route.request().url())
    return route.fulfill({ contentType: 'text/html', body: '<title>Telegram</title>' })
  })
  return visits
}

// Who writes to it -------------------------------------------------------------------------------------------------

/** Somebody's Telegram. Nobody else has this number, so all browsers can link at the same time. */
export type Telegram = { id: number; username: string }
export function newTelegram(): Telegram {
  const id = randomInt(1e13, 2e13)
  return { id, username: `e2e_${id}` }
}

/** The update that Telegram makes of a message */
export function message({ id, username }: Telegram, text: string) {
  const person = { id, first_name: 'Айгерим', username }
  const command = /^\/\w+/.exec(text)?.[0]
  return {
    update_id: randomInt(2 ** 31),
    message: {
      message_id: randomInt(2 ** 31),
      date: Math.floor(Date.now() / 1000),
      from: { ...person, is_bot: false, language_code: 'ru' },
      chat: { ...person, type: 'private' },
      text,
      ...(command && { entities: [{ type: 'bot_command', offset: 0, length: command.length }] }),
    },
  }
}

/** Somebody writes to the bot. Its answer stays in the server; what it has done stands in the database right after. */
export async function write(request: APIRequestContext, from: Telegram, text: string) {
  expect(await callWebhook(request, message(from, text))).toEqual({ status: 200 })
}

// Links ------------------------------------------------------------------------------------------------------------

/** What «Start» in the bot leaves behind; `blocked` once the person has stopped it. */
export async function linkTelegram({ id }: Person, { blocked = false } = {}): Promise<Telegram> {
  const telegram = newTelegram()
  const [telegram_user_id, username] = [telegram.id, telegram.username]
  const link = { user_id: id, telegram_user_id, chat_id: telegram_user_id, username, is_blocked: blocked }
  await must(service.from('telegram_links').insert(link))
  return telegram
}

/** Whose Telegram this account writes to, or null */
export async function linkOf({ id }: Person) {
  const link = await must(
    service
      .from('telegram_links')
      .select('telegram_user_id, chat_id, username, is_blocked')
      .eq('user_id', id)
      .maybeSingle(),
  )
  return link && { id: link.telegram_user_id, chat: link.chat_id, username: link.username, blocked: link.is_blocked }
}

/** «/start …», as the link of «Связать Telegram» brings it to the bot */
export const startWith = (link: string) => `/start ${new URL(link).searchParams.get('start')}`

/** The same without the page: this person has just tapped «Связать Telegram». */
export async function startLinking(person: TestUser): Promise<string> {
  return `/start ${await must((await clientFor(person)).rpc('create_telegram_link_token'))}`
}

/** Asks for links until the database has had enough of this person for ten minutes, and gives the last one that it made. */
export async function useUpLinks(person: TestUser): Promise<string> {
  const client = await clientFor(person)
  for (let start = ''; ;) {
    const { data, error } = await client.rpc('create_telegram_link_token')
    if (error?.code === 'PT429') return start
    if (error) throw error
    start = `/start ${data}`
  }
}

/** The ten minutes of the link that this person has started are over. */
export async function endLink({ id }: Person) {
  const expires_at = new Date(Date.now() - 1000).toISOString()
  await must(service.from('telegram_link_tokens').update({ expires_at }).eq('user_id', id))
}

// Messages ---------------------------------------------------------------------------------------------------------

/** What this person has switched off: the kinds that do not go to Telegram, or all of them */
export async function choiceOf({ id }: Person) {
  const { notification_prefs } = await must(
    service.from('profile_private').select('notification_prefs').eq('user_id', id).single(),
  )
  return notification_prefs
}

/**
 * What this person was told, the oldest first. Everything stands in the app; `pending` waits for the bot as well, `skipped`
 * goes nowhere else.
 */
export async function toldTo({ id }: Person): Promise<[kind: string, telegram: string][]> {
  const notes = await must(
    service.from('notifications').select('kind, telegram_status').eq('user_id', id).order('created_at'),
  )
  return notes.map(({ kind, telegram_status }) => [kind, telegram_status])
}
