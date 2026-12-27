// The pre-flight checks of seed-load.ts and cleanup-load.ts (P6 §5.10), pure so that they are tested without a database.
// Both scripts write with the secret key, so nothing is sent before checkRun() has named the project.

/** process.env and util.parseEnv() output both fit. */
export type LoadEnv = Record<string, string | undefined>

export type LoadMode = 'redeem' | 'claim' | 'smoke'
export type LoadRun = {
  mode: LoadMode | 'cleanup'
  target: 'local' | 'staging' | 'prod'
  url: string
  /** the slug of --campaign: always there for smoke, optional for the cleanup */
  campaign?: string
}
type Check = { run: LoadRun; refusal: null } | { run: null; refusal: string }

type RunInput = {
  script: 'seed-load' | 'cleanup-load'
  argv: string[]
  env: LoadEnv
  /** the parsed .env.<target>.local, or null when it is missing; a local run never asks for it */
  envFile: (target: 'staging' | 'prod') => LoadEnv | null
}

/** What smoke seeds; the campaign must have room for it. */
export const SMOKE_COUPONS = 30

const OPTIONS = ['campaign', 'target', 'confirm-ref']
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']
const refuse = (refusal: string): Check => ({ run: null, refusal })

/** The project ref in https://<ref>.supabase.co, or null for any other address. */
function projectRef(url: string | undefined): string | null {
  if (!url || !URL.canParse(url)) return null
  const { protocol, hostname, pathname, search } = new URL(url)
  if (protocol !== 'https:' || pathname !== '/' || search) return null
  return hostname.match(/^([a-z0-9-]+)\.supabase\.co$/)?.[1] ?? null
}

/** The run that the command line and the loaded environment describe, or why it must not start. */
export function checkRun({ script, argv, env, envFile }: RunInput): Check {
  const words = argv.filter((a) => !a.startsWith('--'))
  const options = new Map<string, string>()
  for (const arg of argv.filter((a) => a.startsWith('--'))) {
    const [, name = '', value] = arg.match(/^--([^=]*)=?(.*)$/) ?? []
    if (!OPTIONS.includes(name)) return refuse(`unknown option --${name}`)
    if (!value) return refuse(`--${name} needs a value: --${name}=…`)
    options.set(name, value)
  }

  let mode: LoadRun['mode'] = 'cleanup'
  if (script === 'seed-load') {
    const word = words.shift()
    if (word !== 'redeem' && word !== 'claim' && word !== 'smoke')
      return refuse('say what to seed: redeem, claim or smoke')
    mode = word
  }
  if (words.length) return refuse(`do not know what to do with "${words.join(' ')}"`)

  const campaign = options.get('campaign')
  if (campaign && !/^[a-z0-9-]{2,40}$/.test(campaign)) return refuse('--campaign takes the slug of a campaign')
  if (mode === 'smoke' && !campaign) return refuse('smoke works inside an existing campaign: pass --campaign=<slug>')
  if (campaign && (mode === 'redeem' || mode === 'claim'))
    return refuse(`${mode} makes its own campaign, --campaign is for smoke and the cleanup`)

  const url = env.SUPABASE_URL?.trim()
  if (!url) return refuse('SUPABASE_URL is not set: load the env file of the project (--env-file=.env.local)')
  const target = options.get('target')
  if (URL.canParse(url) && LOCAL_HOSTS.includes(new URL(url).hostname)) {
    if (target || options.has('confirm-ref'))
      return refuse('SUPABASE_URL is local: load the env file of the target, or drop --target and --confirm-ref')
    return { run: { mode, target: 'local', url, ...(campaign && { campaign }) }, refusal: null }
  }

  if (target !== 'staging' && target !== 'prod')
    return refuse(
      'SUPABASE_URL is a hosted project: pass --target=staging or --target=prod, and --confirm-ref=<project ref>',
    )
  if (target === 'prod' && (mode === 'redeem' || mode === 'claim')) return refuse(`${mode} never runs on production`)
  const ref = projectRef(url)
  if (!ref) return refuse('SUPABASE_URL is neither local nor https://<project ref>.supabase.co')
  if (options.get('confirm-ref') !== ref) return refuse('--confirm-ref must be the project ref in SUPABASE_URL')
  // The label alone proves nothing (P1, scripts/lib/seed-guard.ts): `--env-file=.env.prod.local … --target=staging`
  // with the production ref would seed production.
  if (projectRef(envFile(target)?.SUPABASE_URL?.trim()) !== ref)
    return refuse(`the loaded project is not the one in .env.${target}.local (next to this command)`)
  if (target === 'staging' && projectRef(envFile('prod')?.SUPABASE_URL?.trim()) === ref)
    return refuse('this is the production project: .env.prod.local names it too')
  return { run: { mode, target, url, ...(campaign && { campaign }) }, refusal: null }
}

export type SmokeCampaign = {
  slug: string
  status: string
  mode: string
  redeem_starts_at: string | null
  redeem_ends_at: string | null
  max_coupons: number | null
}

/**
 * Why smoke must leave this campaign alone, or null. It is the one mode that works inside a real campaign, so live
 * coupons, a rehearsal in progress and a closed buffet all stop it (docs/04 §8.6).
 */
export function checkSmokeCampaign(
  campaign: SmokeCampaign | null,
  held: { coupons: number; scans: number },
  now: Date,
): string | null {
  if (!campaign) return 'campaign not found'
  const { slug, status, mode, redeem_starts_at: from, redeem_ends_at: until, max_coupons: max } = campaign
  if (status !== 'live') return `campaign ${slug} is ${status}, not live`
  if (mode !== 'test') return `campaign ${slug} is not in test mode`
  if ((from && new Date(from) > now) || (until && new Date(until) <= now))
    return `the redeem window of ${slug} is not open now: set «Приём в буфете» around this moment`
  if (max !== null && max < SMOKE_COUPONS) return `${slug} allows ${max} coupons, smoke needs ${SMOKE_COUPONS}`
  if (held.coupons || held.scans)
    return `${slug} already holds ${held.coupons} coupon(s) and ${held.scans} scan(s): save the statistics, then «Сбросить тестовые данные»`
  return null
}
