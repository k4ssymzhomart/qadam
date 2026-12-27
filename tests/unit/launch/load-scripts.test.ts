// @vitest-environment node
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// load-guards.test.ts proves the rules; this proves that the scripts ask them before they send anything. The scripts run
// as the operator starts them, in a folder with invented env files, and fake-fetch.mjs stands in for the network.
const STAGING = 'https://stagingref.supabase.co'
const PROD = 'https://prodref.supabase.co'
const OPEN = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'binom',
  school_id: '00000000-0000-4000-8000-000000000002',
  status: 'live',
  mode: 'test',
  redeem_starts_at: null,
  redeem_ends_at: null,
  max_coupons: 300,
}

let folder: string
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'load-scripts-'))
  writeFileSync(join(folder, '.env.staging.local'), `SUPABASE_URL=${STAGING}\n`)
  writeFileSync(join(folder, '.env.prod.local'), `SUPABASE_URL=${PROD}\n`)
})
afterAll(() => rmSync(folder, { recursive: true }))

const loader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href
const network = pathToFileURL(resolve('tests/unit/launch/fake-fetch.mjs')).href

function start(command: string, url: string, { campaign = {}, answer = '' } = {}) {
  const [script = '', ...args] = command.split(' ')
  const child = spawn(
    process.execPath,
    ['--import', loader, '--import', network, resolve(`scripts/launch/${script}.ts`), ...args],
    {
      cwd: folder,
      env: {
        NODE_ENV: 'test',
        SUPABASE_URL: url,
        SUPABASE_PUBLISHABLE_KEY: 'publishable',
        SUPABASE_SECRET_KEY: 'secret',
        FAKE_CAMPAIGN: JSON.stringify({ ...OPEN, ...campaign }),
      },
    },
  )
  let output = ''
  child.stdout.on('data', (text) => (output += text))
  child.stderr.on('data', (text) => (output += text))
  child.stdin.end(answer)
  return new Promise<{ code: number | null; output: string; requests: string[] }>((done) =>
    child.on('close', (code) => done({ code, output, requests: output.match(/(?<=REQUEST )\S+ \S+/g) ?? [] })),
  )
}
const writes = (requests: string[]) => requests.filter((request) => !/^(GET|HEAD) /.test(request))

describe('the load scripts', { timeout: 60_000 }, () => {
  it.each([
    ['seed-load redeem', STAGING, /--target/],
    ['seed-load redeem --target=staging --confirm-ref=prodref', STAGING, /--confirm-ref/],
    ['seed-load claim --target=prod --confirm-ref=prodref', PROD, /claim never runs on production/],
    ['cleanup-load --target=staging --confirm-ref=prodref', PROD, /\.env\.staging\.local/],
  ])('%s is refused before the first request', async (command, url, reason) => {
    const { code, output, requests } = await start(command, url, { answer: 'yes\n' })
    expect(output).toMatch(reason)
    expect({ code, requests }).toEqual({ code: 1, requests: [] })
  })

  const smoke = 'seed-load smoke --campaign=binom'
  const onProduction = `${smoke} --target=prod --confirm-ref=prodref`

  it.each([
    ['in live mode', { mode: 'live' }, /not in test mode/],
    ['closed', { status: 'closed' }, /not live/],
  ])('smoke only looks at a campaign that is %s', async (_, campaign, reason) => {
    const { code, output, requests } = await start(smoke, 'http://127.0.0.1:1', { campaign })
    expect(output).toMatch(reason)
    expect(code).toBe(1)
    expect(requests).toContain('GET /rest/v1/campaigns')
    expect(writes(requests)).toEqual([])
  })

  it.each([
    ['another answer', 'y\n'],
    ['a closed terminal', ''],
  ])('a hosted run writes nothing after %s', async (_, answer) => {
    const { code, output, requests } = await start(onProduction, PROD, { answer })
    expect(output).toContain(`on prod → ${PROD}`)
    expect(output).toMatch(/cancelled, nothing was changed/)
    expect(code).toBe(1)
    expect(writes(requests)).toEqual([])
  })

  it('a hosted run writes after "yes", and says how to remove a seed that stopped halfway', async () => {
    const { code, output, requests } = await start(onProduction, PROD, { answer: 'yes\n' })
    expect(writes(requests)[0]).toBe('POST /auth/v1/admin/users')
    expect(output).toContain('cleanup-load.ts --campaign=binom')
    expect(code).toBe(1)
  })
})
