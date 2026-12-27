// @vitest-environment node
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// The script runs as the operator starts it, in a folder with invented env files, and fake-project.mjs is the network.
const LOCAL = 'http://127.0.0.1:54321'
const PROD = 'https://prodref.supabase.co'
// More than one answer of the Storage API holds, on every level
const FILES = Array.from({ length: 130 }, (_, i) => [
  `person-${i}/QDM-0000-0001/ru.pdf`,
  `person-${i}/QDM-0000-0001/kk.pdf`,
])
  .flat()
  .concat(Array.from({ length: 105 }, (_, i) => `person-0/QDM-0000-${1000 + i}/en.pdf`))

let folder: string
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'purge-certificates-'))
  writeFileSync(join(folder, '.env.staging.local'), 'SUPABASE_URL=https://stagingref.supabase.co\n')
  writeFileSync(join(folder, '.env.prod.local'), `SUPABASE_URL=${PROD}\n`)
})
afterAll(() => rmSync(folder, { recursive: true }))

const loader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href
const network = pathToFileURL(resolve('tests/unit/pdf/fake-project.mjs')).href
type Project = { url?: string; answer?: string; files?: string[]; rows?: number; fault?: string }

function purge(args: string[], { url = LOCAL, answer = '', files = FILES, rows = 235, fault = '' }: Project = {}) {
  const script = resolve('scripts/purge-certificate-cache.ts')
  const child = spawn(
    process.execPath,
    ['--conditions=react-server', '--import', loader, '--import', network, script, ...args],
    {
      cwd: folder,
      env: {
        NODE_ENV: 'test',
        SUPABASE_URL: url,
        SUPABASE_SECRET_KEY: 'secret',
        FAKE_FILES: JSON.stringify(files),
        FAKE_ROWS: String(rows),
        FAKE_FAULT: fault,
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
const changes = (requests: string[]) => requests.filter((request) => /^(DELETE|PATCH|PUT) /.test(request))

describe('scripts/purge-certificate-cache.ts', { timeout: 60_000 }, () => {
  it.each<[string, string[], string, RegExp]>([
    ['without a target on a hosted project', [], PROD, /--target=staging or --target=prod/],
    ['with the label of another project', ['--target=staging'], PROD, /not the one in \.env\.staging\.local/],
    ['with a target on the local stack', ['--target=prod'], LOCAL, /refusing a local SUPABASE_URL/],
    ['with a word it does not know', ['--traget=prod'], PROD, /Unknown option '--traget'/],
    ['without an address', [], '', /SUPABASE_URL and SUPABASE_SECRET_KEY are required/],
  ])('asks nothing of a project %s', async (_how, args, url, reason) => {
    const { code, output, requests } = await purge([...args, '--yes'], { url, answer: 'yes\n' })
    expect(output).toMatch(reason)
    expect({ code, requests }).toEqual({ code: 1, requests: [] })
  })

  it.each([
    ['another answer', 'y\n'],
    ['a closed terminal', ''],
  ])('says what there is, and changes nothing after %s', async (_what, answer) => {
    const { code, output, requests } = await purge(['--target=prod'], { url: PROD, answer })
    expect(output).toContain(`365 files of 235 certificates are kept on prod → ${PROD}`)
    expect(output).toContain('cancelled, nothing was changed')
    expect([code, changes(requests)]).toEqual([1, []])
  })

  it.each<[string, string[], Project]>([
    ['after "yes"', [], { answer: 'yes\n' }],
    ['with --yes', ['--target=prod', '--yes'], { url: PROD }],
  ])('%s removes every file, and only then takes the promise off the rows', async (_how, args, project) => {
    const { code, output, requests } = await purge(args, project)
    expect(changes(requests)).toEqual([
      ...Array(4).fill('DELETE /storage/v1/object/certificates'),
      'PATCH /rest/v1/certificates',
    ])
    expect(output).toContain('LEFT 0 files, body {"pdf_path":null}, filter ?pdf_path=not.is.null')
    expect(output).toContain('removed 365 files, 235 certificates will be drawn anew')
    // Whose certificates they are is nobody's business.
    expect(output).not.toMatch(/person-|QDM-/)
    expect(code).toBe(0)
  })

  it('has nothing to ask when nothing is kept', async () => {
    const { code, output, requests } = await purge([], { files: [], rows: 0 })
    expect(output).not.toContain('Type "yes"')
    expect([code, changes(requests)]).toEqual([0, []])
  })

  it('leaves the rows alone when the files cannot be removed', async () => {
    const { code, requests } = await purge(['--yes'], { fault: 'DELETE /storage/v1/object/certificates' })
    expect([code, changes(requests)]).toEqual([1, ['DELETE /storage/v1/object/certificates']])
  })

  it('says that it has to run again when the rows cannot be written', async () => {
    const { code, output } = await purge(['--yes'], { fault: 'PATCH /rest/v1/certificates' })
    expect(output).toMatch(/the files are gone, the rows are not: 57014\. Run it again/)
    expect(code).toBe(1)
  })
})
