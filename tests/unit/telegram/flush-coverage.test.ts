// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Whoever calls something that writes a notification also has to send it to Telegram (P7 §5.5): with `after(flushTelegram)`,
// or with the helper of its file that does so (`done({ notify: true })`, `changed({ notify })`). Without it nothing breaks,
// the message just waits for the next tick, so only a test notices.

/** The functions of the database that end in a row of `notifications` which may go to Telegram */
const NOTIFYING = [
  'complete_onboarding set_teacher_status set_user_role verify_student_membership submit_school_join_code',
  'record_guardian_consent grant_coordinator set_initiative_status join_initiative leave_initiative confirm_attendance',
  'submit_work review_work moderate_work apply_to_team decide_application register_hackathon_team set_hackathon_status',
  'issue_launch_coupon issue_award_certificate revoke_certificate reissue_certificate finish_hackathon',
].flatMap((names) => names.split(' '))

/** Calls that need no flush, by the function around them */
const SILENT: Record<string, string> = {
  onboardStudent: 'only a new teacher is announced',
  reinstateCertificate: 'nobody is told that a certificate counts again',
  showWorkAgain: 'nobody is told that a work is visible again',
  grantForInitiative: 'the actions that use it flush',
}

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
const callsIn = (code: string) => [
  ...NOTIFYING.filter((name) => new RegExp(`\\.rpc\\(\\s*'${name}'`).test(code)),
  ...(/\.from\('reports'\)\s*\.insert\(/.test(code) ? ['insert into reports'] : []),
]
const flushes = (code: string) => /after\(flushTelegram|notify(:|\s*\})/.test(code)

/** One entry for each function at the top level of a file that calls something of the list */
const callers = walk('src')
  .filter((path) => /\.tsx?$/.test(path) && !path.endsWith('supabase/types.ts'))
  .flatMap((path) =>
    readFileSync(path, 'utf8')
      .split(/\n(?=(?:export )?(?:async )?function |(?:export )?const \w+ = )/)
      .flatMap((code) => {
        const calls = callsIn(code)
        const name = /(?:function|const) (\w+)/.exec(code)?.[1] ?? '?'
        return calls.length > 0 ? [{ path, name, code, calls }] : []
      }),
  )

describe('what notifies also flushes', () => {
  it('finds the callers', () => {
    const files = new Set(callers.map(({ path }) => path))
    expect(files.size).toBeGreaterThanOrEqual(11)
    // Every function of the list has a caller, so none of the names is misspelt.
    expect(NOTIFYING.filter((name) => !callers.some(({ calls }) => calls.includes(name)))).toEqual([])
  })
  it.each(callers.map(({ path, name, calls, code }) => [`${path} › ${name}`, calls.join(', '), name, code] as const))(
    '%s (%s)',
    (_, __, name, code) => {
      expect(flushes(code) || name in SILENT, 'add `after(flushTelegram)` after the call').toBe(true)
    },
  )
  it('the helper of a file really does it', () => {
    for (const path of new Set(callers.filter(({ code }) => flushes(code)).map((caller) => caller.path)))
      expect(readFileSync(path, 'utf8'), path).toContain('after(flushTelegram')
  })
})
