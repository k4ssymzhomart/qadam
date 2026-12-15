import { describe, expect, it } from 'vitest'
import { checkSeedTarget } from '../../scripts/lib/seed-guard'

// scripts/seed-hosted.ts refuses to run against the wrong project: the target label must match the env file it
// names (.env.<target>.local), so --demo can never reach production through a mismatched --env-file.
const staging = { SUPABASE_URL: 'https://staging-ref.supabase.co', SUPABASE_PROJECT_REF: 'staging-ref' }
const prod = { SUPABASE_URL: 'https://prod-ref.supabase.co', SUPABASE_PROJECT_REF: 'prod-ref' }

describe('checkSeedTarget', () => {
  it('accepts a target whose env file matches the loaded environment', () => {
    expect(checkSeedTarget({ target: 'staging', demo: true, env: staging, targetFile: staging })).toBeNull()
    expect(checkSeedTarget({ target: 'prod', demo: false, env: prod, targetFile: prod })).toBeNull()
  })

  it('refuses a missing target, --demo on prod and a local URL', () => {
    expect(checkSeedTarget({ target: undefined, demo: false, env: staging, targetFile: staging })).toMatch(/--target/)
    expect(checkSeedTarget({ target: 'prod', demo: true, env: prod, targetFile: prod })).toMatch(/staging only/)
    const local = { SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_PROJECT_REF: '' }
    expect(checkSeedTarget({ target: 'staging', demo: false, env: local, targetFile: local })).toMatch(/local/)
  })

  it('refuses when the loaded environment is another project than the target file', () => {
    // pnpm exec tsx --env-file=.env.prod.local scripts/seed-hosted.ts --target=staging --demo
    expect(checkSeedTarget({ target: 'staging', demo: true, env: prod, targetFile: staging })).toMatch(/mismatch/)
    expect(checkSeedTarget({ target: 'staging', demo: false, env: staging, targetFile: null })).toMatch(
      /\.env\.staging\.local/,
    )
  })
})
