import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// A teacher and their students share rows of `hours_ledger`. Deleted at the same moment, they can wait for each other until
// Postgres ends one of them with a deadlock, and a test that has passed fails in its clean-up (P7 §9.3).
it('the browser tests delete their people one after another', () => {
  const files = readdirSync('tests/e2e', { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'))
  const atOnce = files.filter((name) =>
    /Promise\.all\w*\([^]{0,80}?deleteUser\(/.test(readFileSync(`tests/e2e/${name}`, 'utf8')),
  )
  expect(files).toContain('fixtures/users.ts')
  expect(atOnce).toEqual([])
})
