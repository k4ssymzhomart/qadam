// scripts/purge-certificate-cache.ts — throws away the kept PDFs of all certificates (P7 §5.8). The certificates themselves
// stay as they are, and the next download draws a new file. Run it once something that is printed on every one of them has
// changed and is live (the layout, a text, a font, the address of the site), and note the run in PROGRESS.md.
//   pnpm exec tsx --conditions=react-server --env-file=.env.local scripts/purge-certificate-cache.ts
//   pnpm exec tsx --conditions=react-server --env-file=.env.prod.local scripts/purge-certificate-cache.ts --target=prod
// It says how much there is and waits for "yes" (or takes --yes). A target is checked against .env.<target>.local, as in
// seed-hosted.ts. `--conditions=react-server` lets a script read the server modules of the app.
import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { parseArgs, parseEnv } from 'node:util'
import { listAll, removeAll } from '../src/features/jobs/storage'
import type { Database } from '../src/lib/supabase/types'
import { checkSeedTarget } from './lib/seed-guard'

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']

const say = (line: string) => console.log(`purge-certificate-cache: ${line}`)

function readEnvFile(target: string | undefined) {
  const file = `.env.${target}.local`
  return (target === 'staging' || target === 'prod') && existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : null
}

/** Another answer, and a closed terminal, mean no. */
async function agreed(): Promise<boolean> {
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await new Promise<string>((resolve) => {
    terminal.once('close', () => resolve(''))
    terminal.question('Type "yes" to remove them: ', resolve)
  })
  terminal.close()
  return answer.trim() === 'yes'
}

async function main() {
  const { target, yes } = parseArgs({ options: { target: { type: 'string' }, yes: { type: 'boolean' } } }).values
  const { SUPABASE_URL: url = '', SUPABASE_SECRET_KEY: key = '' } = process.env
  if (!URL.canParse(url) || !key) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY are required: load an env file')
  if (target !== undefined || !LOCAL_HOSTS.includes(new URL(url).hostname)) {
    const problem = checkSeedTarget({ target, demo: false, env: process.env, targetFile: readEnvFile(target) })
    if (problem) throw new Error(problem)
  }

  const admin = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const bucket = admin.storage.from('certificates')
  const files = (await listAll(bucket)).map(({ path }) => path)
  const promised = await admin
    .from('certificates')
    .select('id', { count: 'exact', head: true })
    .not('pdf_path', 'is', null)
  if (promised.error) throw new Error(`certificates: ${promised.status}`)
  say(`${files.length} files of ${promised.count} certificates are kept on ${target ?? 'the local stack'} → ${url}`)
  if (files.length === 0 && promised.count === 0) return
  if (!yes && !(await agreed())) throw new Error('cancelled, nothing was changed')

  // The files first. A row that no longer promises a file gets the promise back with the next download in one language, and
  // the old files in the other languages would be served again.
  const removed = await removeAll(bucket, files)
  const rows = await admin
    .from('certificates')
    .update({ pdf_path: null }, { count: 'exact' })
    .not('pdf_path', 'is', null)
  if (rows.error) throw new Error(`the files are gone, the rows are not: ${rows.error.code}. Run it again`)
  say(`removed ${removed} files, ${rows.count} certificates will be drawn anew`)
}

main().catch((error: Error) => {
  console.error(`purge-certificate-cache: ${error.message}`)
  process.exit(1)
})
