// The pre-flight checks of scripts/seed-hosted.ts (P1 §5.7), pure so they can be unit-tested.

/** Reads SUPABASE_URL and SUPABASE_PROJECT_REF; process.env and util.parseEnv() output both fit. */
export type SeedEnv = Record<string, string | undefined>

type SeedCheck = {
  target: string | undefined
  demo: boolean
  /** the environment the script runs with (from --env-file or the shell) */
  env: SeedEnv
  /** the parsed .env.<target>.local, or null when it is missing */
  targetFile: SeedEnv | null
}

const LOCAL_URL = /localhost|127\.0\.0\.1|\[::1\]/
const same = (a: string | undefined, b: string | undefined) => !!a?.trim() && a.trim() === b?.trim()

/**
 * Returns why the run must stop, or null. The target label alone proves nothing: the loaded environment must be the
 * project that `.env.<target>.local` names, so `--env-file=.env.prod.local --target=staging --demo` stops here.
 */
export function checkSeedTarget({ target, demo, env, targetFile }: SeedCheck): string | null {
  if (target !== 'staging' && target !== 'prod') return 'pass --target=staging or --target=prod'
  if (demo && target === 'prod') return '--demo is staging only'
  if (LOCAL_URL.test(env.SUPABASE_URL ?? ''))
    return 'refusing a local SUPABASE_URL (the local stack uses supabase/seed.sql)'
  const file = `.env.${target}.local`
  if (!targetFile) return `${file} not found: --target=${target} checks the run against that file`
  if (!same(env.SUPABASE_URL, targetFile.SUPABASE_URL))
    return `project mismatch: SUPABASE_URL is not the one in ${file}`
  if (targetFile.SUPABASE_PROJECT_REF?.trim() && !same(env.SUPABASE_PROJECT_REF, targetFile.SUPABASE_PROJECT_REF))
    return `project mismatch: SUPABASE_PROJECT_REF is not the one in ${file}`
  return null
}
