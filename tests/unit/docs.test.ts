// docs/03 owns the names, and the owner sets the launch up by docs/06 alone. What both repeat from the code is held to the code
// here (prompt P7 §3: «correct any of these facts that changed while building»).
import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DB_ERROR_KEYS } from '@/lib/error-keys'

const read = (file: string) => readFileSync(file, 'utf8')
const architecture = read('docs/03-architecture.md')
const runbook = read('docs/04-launch-runbook.md')
const guide = read('docs/06-owner-setup.md')
/** The texts of the app; they keep short words together with no-break spaces. */
const russian = read('messages/ru.json').replace(/\u00a0/g, ' ')

/** From a heading to the next one */
function section(text: string, heading: string): string {
  const [, rest = ''] = text.split(`\n${heading}`)
  expect(rest, `no heading «${heading}»`).not.toBe('')
  return rest.split(/\n#{2,3} /)[0]!
}
const all = (text: string, pattern: RegExp) => [...new Set(Array.from(text.matchAll(pattern), ([, found]) => found!))]
const linesWith = (name: string) =>
  architecture
    .split('\n')
    .filter((line) => new RegExp(`\\b${name}\\b`).test(line))
    .join('\n')

const P7 = ['20261225000500_jobs_notifications.sql', '20261225000600_p7_hardening.sql'].map((file) =>
  read(`supabase/migrations/${file}`),
)

describe('docs/03 and the database', () => {
  it('names only migrations that exist', () => {
    const named = all(architecture, /\b(20\d{12}_\w+\.sql)/g)
    expect(named.filter((file) => !existsSync(`supabase/migrations/${file}`))).toEqual([])
  })

  it('knows every function of phase 7 with the errors it raises', () => {
    const missing = P7.flatMap((sql) =>
      sql.split(/^create (?:or replace )?function (?:public|private)\./m).slice(1),
    ).flatMap((code) => {
      const name = /^\w+/.exec(code)![0]
      const lines = linesWith(name)
      if (!lines) return [name]
      return all(code, /raise exception '(\w+)'/g)
        .filter((key) => !lines.includes(`\`${key}\``))
        .map((key) => `${name}: ${key}`)
    })
    expect(missing).toEqual([])
  })

  it('names the columns that nobody reads through the Data API, for each table with a list of columns', () => {
    const rights = section(architecture, '### §7.5')
    const lists = P7.flatMap((sql) => [
      ...sql.matchAll(/attrelid = 'public\.(\w+)'::regclass[\s\S]*?attname not in \(([^)]+)\)/g),
    ])
    expect(lists.map(([, table]) => table)).toEqual(['profile_private', 'profiles'])
    for (const [, table, columns] of lists) {
      const line = rights.split('\n').find((text) => text.startsWith(`SELECT on \`${table}\``)) ?? ''
      expect(all(columns!, /'(\w+)'/g).filter((column) => !line.includes(`\`${column}\``))).toEqual([])
    }
  })

  it('lists every error key that the app translates', () => {
    const keys = section(architecture, '### §8.13')
    expect([...DB_ERROR_KEYS].filter((key) => !keys.includes(`\`${key}\``))).toEqual([])
  })
})

describe('docs/03 and the app', () => {
  it('lists every folder of features, and the tests of the database that phase 7 added', () => {
    const [, domains = ''] = /^Domains: (.+)/m.exec(section(architecture, '### §3.3')) ?? []
    expect(readdirSync('src/features').filter((folder) => !domains.includes(`\`${folder}\``))).toEqual([])
    const tests = globSync('supabase/tests/7*.sql').map((file) => basename(file, '.sql'))
    expect(tests.length).toBeGreaterThan(3)
    const named = section(architecture, '### §19.3')
    expect(tests.filter((test) => !named.includes(`\`${test}\``))).toEqual([])
  })

  it.each([
    ['certificates/[code]/pdf', '### §14.3'],
    ['telegram/webhook', '### §13.2'],
    ['cron/tick', '### §12.7'],
  ])('names every status that /api/%s answers', (route, heading) => {
    const answers = all(read(`src/app/api/${route}/route.ts`), /[(:?] ?([2-5]\d\d)\b/g)
    expect(answers.length).toBeGreaterThan(1)
    const text = section(architecture, heading)
    expect(answers.filter((status) => !new RegExp(`\\b${status}\\b`).test(text))).toEqual([])
  })

  it('prints the schedules of vercel.json', () => {
    const [, json = ''] = /```json\n([\s\S]+?)```/.exec(section(architecture, '### §20.2')) ?? []
    const config = JSON.parse(read('vercel.json'))
    expect({ $schema: config.$schema, ...JSON.parse(json) }).toEqual(config)
  })

  it('says how often each scheduled task may run', () => {
    const rows = section(architecture, '### §12.7').split('\n')
    const tasks = [...read('src/features/jobs/tick.ts').matchAll(/name: '(\w+)',\s+every: '([^']+)'/g)]
    expect(tasks.length).toBeGreaterThan(8)
    const wrong = tasks.filter(([, name, every]) => !rows.some((row) => row.startsWith(`| \`${name}\` | ${every} `)))
    expect(wrong.map(([, name]) => name)).toEqual([])
  })

  it('gives the size of the QR code on a certificate', () => {
    const [, size] = /const QR = (\d+)/.exec(read('src/lib/pdf/certificate.ts')) ?? []
    expect(section(architecture, '### §14.3')).toContain(`QR (${size} pt)`)
  })
})

describe('docs/06, the steps of the owner', () => {
  it('leads only to files, commands and pages that exist', () => {
    const files = [
      ...all(guide, /\b(scripts\/[\w.-]+\.\w+)/g),
      ...all(guide, /\]\((?!https?:)([^)#]+)/g).map((link) => `docs/${link}`),
    ]
    expect(files.length).toBeGreaterThan(5)
    expect(files.filter((file) => !existsSync(file))).toEqual([])

    const pages = globSync('src/app/**/page.tsx').map((file) => file.replace(/^src\/app|\/\([^)]+\)|\/page\.tsx$/g, ''))
    expect(all(guide, /`(\/(?:admin|me)\b[a-z/]*)`/g).filter((page) => !pages.includes(page))).toEqual([])
  })

  it('names only settings that the code or its scripts read', () => {
    const code = globSync(['src/**/*.{ts,tsx}', 'scripts/**/*.{ts,mts,sh}']).map(read).join('\n')
    const names = all(guide, /`([A-Z][A-Z0-9]*_[A-Z0-9_]+)`/g)
    expect(names.length).toBeGreaterThan(5)
    expect(names.filter((name) => !new RegExp(`\\b${name}\\b`).test(code))).toEqual([])
  })

  it('quotes the buttons and titles of the app as they are written there', () => {
    const quoted = all(guide, /«([^»]*[а-яё][^»]*)»/gi)
    expect(quoted.length).toBeGreaterThan(5)
    expect(quoted.filter((words) => !russian.includes(words))).toEqual([])
  })

  it('gives the letters the subjects of the local stack, once there is a sender', () => {
    const subjects = all(read('supabase/config.jsonc'), /^\s+"subject": "(.+)"/gm)
    expect(subjects.length).toBeGreaterThan(1)
    const steps = section(guide, '## 3.')
    expect(subjects.filter((subject) => !steps.includes(`\`${subject}\``))).toEqual([])
    // Without an SMTP server of its own a free project of Supabase keeps the letters it has.
    expect(section(guide, '## 2.')).not.toContain('Templates')
    expect(steps.indexOf('Templates')).toBeGreaterThan(steps.indexOf('SMTP Settings'))
  })

  it('has the bot in section 6: the health card on /admin sends the admin there', () => {
    expect(russian).toContain('Подключите его по инструкции владельца, раздел 6.')
    expect(section(guide, '## 6.')).toContain('BotFather')
  })

  it('sets the limits of the launch day back, as the launch plan does', () => {
    const [, signIns, checks, renewals] =
      /^\| Rate limits, defaults .*sign-ins (\d+) per 5 min.*verify (\d+) per 5 min.*token (\d+) per 5 min/m.exec(
        architecture,
      ) ?? []
    expect([signIns, checks, renewals]).toEqual(['30', '30', '150'])
    const defaults = `sign-ups and sign-ins ${signIns}, verifications ${checks}, token refreshes ${renewals}`
    expect(section(guide, '## 7.')).toContain(defaults)
    expect(section(runbook, '### §7.6')).toContain(defaults)
  })
})
