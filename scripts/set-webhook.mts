// Tells Telegram where the bot lives and which commands it has (docs/03 §13.1, P7 §5.7). It changes the real bot, so the owner
// runs it, once and after a change of the address, the secret or the commands:
//   node --env-file=.env.prod.local scripts/set-webhook.mts
// The variables: NEXT_PUBLIC_SITE_URL (the production address), TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET.
import { Api, GrammyError } from 'grammy'
import en from '../messages/en.json' with { type: 'json' }
import kk from '../messages/kk.json' with { type: 'json' }
import ru from '../messages/ru.json' with { type: 'json' }

type Settings = { siteUrl: string; token: string; secret: string }

/** What is wrong with the variables, by their names: a value never reaches the screen. */
export function problemsWith({ siteUrl, token, secret }: Settings): string[] {
  const site = URL.canParse(siteUrl) ? new URL(siteUrl) : null
  const isPublic = site?.protocol === 'https:' && site.origin === siteUrl && site.hostname.includes('.')
  return [
    !isPublic &&
      'NEXT_PUBLIC_SITE_URL must be the public address, like https://example.com, without a slash at the end',
    !/^\d+:[\w-]{30,}$/.test(token) && 'TELEGRAM_BOT_TOKEN must be the token that @BotFather gave',
    !/^[\w-]{16,256}$/.test(secret) &&
      'TELEGRAM_WEBHOOK_SECRET must be 16 to 256 characters out of A-Z a-z 0-9 _ - (openssl rand -hex 32)',
  ].filter((problem) => problem !== false)
}

const COMMANDS = ['qr', 'events', 'coupon', 'help', 'unlink'] as const
const menu = (messages: typeof ru) =>
  COMMANDS.map((command) => ({ command, description: messages.telegram.commands[command] }))

export async function setUpBot(api: Api, { siteUrl, secret }: Omit<Settings, 'token'>) {
  await api.setWebhook(`${siteUrl}/api/telegram/webhook`, {
    secret_token: secret,
    // What people wrote while there was no bot is old by now.
    drop_pending_updates: true,
    allowed_updates: ['message', 'callback_query'],
  })
  await api.setMyCommands(menu(ru)) // for every language that has no menu of its own
  await api.setMyCommands(menu(kk), { language_code: 'kk' })
  await api.setMyCommands(menu(en), { language_code: 'en' })
  return { webhook: await api.getWebhookInfo(), me: await api.getMe() }
}

if (import.meta.main) {
  const { NEXT_PUBLIC_SITE_URL: siteUrl = '', TELEGRAM_BOT_TOKEN: token = '' } = process.env
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? ''
  const problems = problemsWith({ siteUrl, token, secret })
  if (problems.length > 0) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  try {
    const { webhook, me } = await setUpBot(new Api(token), { siteUrl, secret })
    console.log(webhook)
    console.log(`\nTELEGRAM_BOT_INFO for the production environment in Vercel:\n${JSON.stringify(me)}`)
  } catch (error) {
    // The error itself holds the secret or the token.
    console.error(
      error instanceof GrammyError
        ? `Telegram refused: ${error.error_code} ${error.description}`
        : 'No answer from Telegram',
    )
    process.exit(1)
  }
}
