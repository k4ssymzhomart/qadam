// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// scripts/backup-db.sh with a home folder of its own and a pnpm that only notes what it was asked for: no database is touched.
const REF = 'abcdefghijklmnopqrst'
const PASSPHRASE = 'not a real passphrase'
const loaded = { SUPABASE_PROJECT_REF: REF, SUPABASE_URL: `https://${REF}.supabase.co` }
const DUMP = `SET session_replication_role = replica;
COPY "public"."profiles" ("id", "display_name") FROM stdin;
1\tАружан
2\tДанияр
\\.
COPY "public"."certificates" ("id") FROM stdin;
\\.
COPY "public"."works" ("id") FROM stdin;
7
\\.
--
-- PostgreSQL database dump complete
--
RESET ALL;
`
let home: string
const backups = () => join(home, 'qadam-backups')
/** Every file in the folder of the day */
const saved = () => readdirSync(backups(), { recursive: true, encoding: 'utf8' }).filter((name) => name.includes('/'))
const calls = () =>
  existsSync(join(home, 'calls')) ? readFileSync(join(home, 'calls'), 'utf8').trim().split('\n') : []

function run(args: string[], env: Record<string, string> = {}, typed = [PASSPHRASE, PASSPHRASE]) {
  const { status, stdout, stderr } = spawnSync('bash', ['scripts/backup-db.sh', ...args], {
    env: { NODE_ENV: 'test', PATH: `${home}:${process.env.PATH}`, HOME: home, ...env },
    input: typed.map((line) => `${line}\n`).join(''),
    encoding: 'utf8',
  })
  return { status, stdout, stderr }
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'backup-'))
  writeFileSync(join(home, 'dump.sql'), DUMP)
  writeFileSync(
    join(home, 'pnpm'),
    '#!/bin/sh\necho "$*" >> "$HOME/calls"\ncat "$HOME/dump.sql"\nexit "${FAKE_EXIT:-0}"\n',
  )
  chmodSync(join(home, 'pnpm'), 0o755)
})
afterEach(() => rmSync(home, { recursive: true }))

// openssl takes its time on purpose, and a busy machine makes it more.
describe('scripts/backup-db.sh', { timeout: 30_000 }, () => {
  it.each([
    ['no address', [], loaded, /name one database/],
    ['the linked project', ['--remote'], loaded, /name one database/],
    ['an empty variable', ['--remote='], {}, /project ref of 20 letters/],
    ['a connection string', ['--remote=postgresql://u:p@db.test/postgres'], loaded, /project ref of 20 letters/],
    ['the name of a branch', ['--remote=main'], loaded, /project ref of 20 letters/],
    ['two at once', ['--local', `--remote=${REF}`], loaded, /name one database/],
    ['no env file', [`--remote=${REF}`], {}, /SUPABASE_PROJECT_REF/],
    ['the env file of another project', [`--remote=${'z'.repeat(20)}`], loaded, /SUPABASE_PROJECT_REF/],
    [
      'an env file that mixes two',
      [`--remote=${REF}`],
      { ...loaded, SUPABASE_URL: `https://${'z'.repeat(20)}.supabase.co` },
      /SUPABASE_URL/,
    ],
  ])('refuses %s before it asks for anything', (_, args, env, message) => {
    const { status, stderr } = run(args, env)
    expect(status).toBe(1)
    expect(stderr).toMatch(message)
    expect(stderr).not.toContain('u:p@')
    expect(calls()).toEqual([])
    expect(existsSync(backups())).toBe(false)
  })

  it('names the project in every one of the three dumps', () => {
    expect(run([`--remote=${REF}`], loaded).status).toBe(0)
    const dump = `exec supabase db dump --output-format text --remote=${REF}`
    expect(calls()).toEqual([
      `${dump} --role-only --keep-comments`,
      `${dump} --keep-comments`,
      `${dump} --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes`,
    ])
    expect(saved().every((name) => /^\d{4}-\d\d-\d\d\/[a-z]{20}-\d{6}-\w+\.sql\.enc$/.test(name))).toBe(true)
  })

  it('saves three files that nobody else can read and that open with the passphrase', () => {
    const { status, stdout, stderr } = run(['--local'])
    expect(status).toBe(0)
    expect(calls().join()).not.toContain('--remote')
    expect(
      saved()
        .map((name) => name.replace(/^.*\d{6}-/, ''))
        .sort(),
    ).toEqual(['data.sql.enc', 'roles.sql.enc', 'schema.sql.enc'])
    for (const file of saved().map((name) => join(backups(), name))) {
      expect(statSync(file).mode & 0o777).toBe(0o600)
      expect(readFileSync(file).includes('Аружан')).toBe(false)
      // The command that the restore drill gives, with the passphrase in place of the question
      const open = 'enc -d -aes-256-cbc -md sha256 -pbkdf2 -iter 600000 -pass stdin -in'.split(' ')
      expect(execFileSync('openssl', [...open, file], { input: PASSPHRASE, encoding: 'utf8' })).toBe(DUMP)
    }
    expect(statSync(backups()).mode & 0o777).toBe(0o700)
    expect(stdout).toContain('profiles in the dump: 2\ncertificates in the dump: 0\n')
    expect(stdout + stderr).not.toContain(PASSPHRASE)
  })

  it.each([
    ['fails', { FAKE_EXIT: '1' }, DUMP, /the dump has failed/],
    ['is cut off', {}, DUMP.slice(0, 200), /the dump is not complete/],
    ['is empty', {}, '', /the dump is not complete/],
  ])('when a dump %s, nothing is left that looks like a backup', (_, env, dump, message) => {
    writeFileSync(join(home, 'dump.sql'), dump)
    const { status, stderr } = run(['--local'], env as Record<string, string>)
    expect(status).toBe(1)
    expect(stderr).toMatch(message)
    expect(saved()).toEqual([])
  })

  it.each([
    ['differ', [PASSPHRASE, 'not a real passphrasf'], /differ/],
    ['are short', ['short one', 'short one'], /shorter than 12/],
    ['are missing', [], /no passphrase/],
  ])('refuses passphrases that %s', (_, typed, message) => {
    const { status, stderr } = run(['--local'], {}, typed)
    expect(status).toBe(1)
    expect(stderr).toMatch(message)
    expect(calls()).toEqual([])
  })

  it('never writes into a git repository', () => {
    execFileSync('git', ['init', '--quiet', home])
    const { status, stderr } = run(['--local'])
    expect(status).toBe(1)
    expect(stderr).toMatch(/is inside a git repository/)
    expect(calls()).toEqual([])
    expect(readdirSync(backups())).toEqual([])
  })
})
