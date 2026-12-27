// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { checkRun, checkSmokeCampaign, type LoadEnv, type SmokeCampaign } from '../../../scripts/launch/load-guards'

// The load kit writes hundreds of synthetic people, so it stops before the first request unless the project is the one
// the operator has named (P6 §5.10). None of this needs a database.
const LOCAL = { SUPABASE_URL: 'http://127.0.0.1:54321' }
const STAGING = { SUPABASE_URL: 'https://stagingref.supabase.co' }
const PROD = { SUPABASE_URL: 'https://prodref.supabase.co' }

type Files = { staging: LoadEnv | null; prod: LoadEnv | null }
const run =
  (script: 'seed-load' | 'cleanup-load') =>
  (command: string, env: LoadEnv, files: Files = { staging: STAGING, prod: PROD }) =>
    checkRun({ script, argv: command.split(' ').filter(Boolean), env, envFile: (target) => files[target] })
const seed = run('seed-load')
const cleanup = run('cleanup-load')

describe('checkRun on the local stack', () => {
  it('needs no target', () => {
    expect(seed('redeem', LOCAL).run).toEqual({ mode: 'redeem', target: 'local', url: LOCAL.SUPABASE_URL })
    expect(seed('smoke --campaign=launch', LOCAL).run).toMatchObject({ mode: 'smoke', campaign: 'launch' })
    expect(cleanup('', LOCAL).run).toMatchObject({ mode: 'cleanup', target: 'local' })
    for (const url of ['http://localhost:54321', 'http://[::1]:54321'])
      expect(seed('claim', { SUPABASE_URL: url }).run?.target).toBe('local')
  })

  it('never opens the env file of a hosted project', () => {
    const envFile = vi.fn(() => PROD)
    checkRun({ script: 'seed-load', argv: ['redeem'], env: LOCAL, envFile })
    expect(envFile).not.toHaveBeenCalled()
  })

  it('refuses a target, because the operator then means another project', () => {
    expect(seed('redeem --target=staging --confirm-ref=stagingref', LOCAL).refusal).toMatch(/is local/)
    expect(cleanup('--target=prod --confirm-ref=prodref --campaign=binom', LOCAL).refusal).toMatch(/is local/)
  })
})

describe('checkRun on a hosted project', () => {
  it('refuses without --target', () => {
    for (const run of [seed('redeem', STAGING), seed('smoke --campaign=binom', PROD), cleanup('', PROD)])
      expect(run.refusal).toMatch(/hosted project.*--target/)
  })

  it('refuses without the project ref of SUPABASE_URL in --confirm-ref', () => {
    expect(seed('redeem --target=staging', STAGING).refusal).toMatch(/--confirm-ref/)
    expect(seed('redeem --target=staging --confirm-ref=prodref', STAGING).refusal).toMatch(/--confirm-ref/)
    expect(cleanup('--target=prod --confirm-ref=stagingref', PROD).refusal).toMatch(/--confirm-ref/)
    // The refusal does not hand out the word it asks for
    expect(seed('redeem --target=staging --confirm-ref=x', STAGING).refusal).not.toContain('=stagingref')
  })

  it('lets redeem and claim run on staging only', () => {
    expect(seed('redeem --target=staging --confirm-ref=stagingref', STAGING).run).toEqual({
      mode: 'redeem',
      target: 'staging',
      url: STAGING.SUPABASE_URL,
    })
    expect(seed('claim --target=staging --confirm-ref=stagingref', STAGING).run?.mode).toBe('claim')
    expect(seed('redeem --target=prod --confirm-ref=prodref', PROD).refusal).toMatch(/never runs on production/)
    expect(seed('claim --target=prod --confirm-ref=prodref', PROD).refusal).toMatch(/never runs on production/)
  })

  it('lets smoke and the cleanup run on production', () => {
    expect(seed('smoke --campaign=binom --target=prod --confirm-ref=prodref', PROD).run).toEqual({
      mode: 'smoke',
      campaign: 'binom',
      target: 'prod',
      url: PROD.SUPABASE_URL,
    })
    expect(cleanup('--campaign=binom --target=prod --confirm-ref=prodref', PROD).run?.target).toBe('prod')
  })

  it('does not believe the label: the project must be the one of .env.<target>.local', () => {
    // --env-file=.env.prod.local … redeem --target=staging --confirm-ref=<prod ref>
    expect(seed('redeem --target=staging --confirm-ref=prodref', PROD).refusal).toMatch(/\.env\.staging\.local/)
    expect(seed('redeem --target=staging --confirm-ref=prodref', PROD, { staging: null, prod: PROD }).refusal).toMatch(
      /\.env\.staging\.local/,
    )
    // .env.staging.local was copied from .env.prod.local
    expect(seed('redeem --target=staging --confirm-ref=prodref', PROD, { staging: PROD, prod: PROD }).refusal).toMatch(
      /production/,
    )
  })

  it('takes only the exact host names for local, and only supabase.co for hosted', () => {
    for (const url of [
      'https://localhost.example.com',
      'https://127.0.0.1.nip.io',
      'https://prodref.supabase.co/?x=localhost',
      'https://api.example.com',
      'http://prodref.supabase.co',
      'https://prodref.supabase.co.example.com',
    ])
      expect(seed('redeem --target=staging --confirm-ref=prodref', { SUPABASE_URL: url }).run ?? null, url).toBeNull()
    expect(seed('redeem', {}).refusal).toMatch(/SUPABASE_URL is not set/)
    expect(seed('redeem', { SUPABASE_URL: 'not a url' }).refusal).toMatch(/SUPABASE_URL/)
  })
})

describe('checkRun and the command line', () => {
  it('knows its modes and options, so a typing error does not run something else', () => {
    expect(seed('', LOCAL).refusal).toMatch(/redeem, claim or smoke/)
    expect(seed('burst', LOCAL).refusal).toMatch(/redeem, claim or smoke/)
    expect(seed('redeem claim', LOCAL).refusal).toMatch(/claim/)
    expect(cleanup('--campain=binom', LOCAL).refusal).toMatch(/--campain/)
    expect(cleanup('binom', LOCAL).refusal).toMatch(/binom/)
    expect(cleanup('--campaign', LOCAL).refusal).toMatch(/--campaign/)
    expect(cleanup('--campaign=', LOCAL).refusal).toMatch(/--campaign/)
    expect(cleanup('--campaign=../binom', LOCAL).refusal).toMatch(/--campaign/)
  })

  it('wants --campaign for smoke, and for smoke only', () => {
    expect(seed('smoke', LOCAL).refusal).toMatch(/--campaign/)
    expect(seed('redeem --campaign=launch', LOCAL).refusal).toMatch(/its own campaign/)
  })
})

describe('checkSmokeCampaign', () => {
  const now = new Date('2026-12-29T09:00:00Z')
  const ready: SmokeCampaign = {
    slug: 'binom',
    status: 'live',
    mode: 'test',
    redeem_starts_at: '2026-12-29T08:30:00+00:00',
    redeem_ends_at: '2026-12-29T10:30:00+00:00',
    max_coupons: 30,
  }
  const empty = { coupons: 0, scans: 0 }
  const check = (change: Partial<SmokeCampaign>, held = empty) => checkSmokeCampaign({ ...ready, ...change }, held, now)

  it('accepts a live campaign in test mode with an open window and nothing in it', () => {
    expect(check({})).toBeNull()
    expect(check({ max_coupons: null, redeem_starts_at: null, redeem_ends_at: null })).toBeNull()
  })

  it('refuses a campaign that is not live, or not in test mode', () => {
    expect(checkSmokeCampaign(null, empty, now)).toMatch(/not found/)
    for (const status of ['draft', 'closed']) expect(check({ status })).toMatch(/not live/)
    expect(check({ mode: 'live' })).toMatch(/test mode/)
  })

  it('refuses a closed redeem window, too few coupons and a campaign with data', () => {
    expect(check({ redeem_starts_at: '2026-12-29T09:00:01+00:00' })).toMatch(/window/)
    expect(check({ redeem_ends_at: '2026-12-29T09:00:00+00:00' })).toMatch(/window/)
    expect(check({ max_coupons: 29 })).toMatch(/30/)
    expect(check({}, { coupons: 1, scans: 0 })).toMatch(/1 coupon/)
    expect(check({}, { coupons: 0, scans: 2 })).toMatch(/2 scan/)
  })
})
