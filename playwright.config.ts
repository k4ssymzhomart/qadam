import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// docs/03 §19.5 + P1 §9.3. Fixtures and the server read the same values from .env.local.
if (existsSync('.env.local')) process.loadEnvFile('.env.local')

// `@screens` specs write docs/screens/<phase>/ and run only on demand: SCREENS=1 pnpm test:e2e
const screens = Boolean(process.env.SCREENS)

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  grep: screens ? /@screens/ : undefined,
  grepInvert: screens ? undefined : /@screens/,
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'Mobile Chrome', use: { ...devices['Pixel 7'] } },
    { name: 'Mobile Safari', use: { ...devices['iPhone 14'] } },
    { name: 'Desktop Chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    // The default 60 s would also have to cover `next build` on a cold runner.
    command: 'pnpm build && pnpm start',
    url: 'http://localhost:3000',
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    // Build-time test flags only (later phases add theirs here, never on Vercel).
    env: { NEXT_PUBLIC_E2E: '1' },
  },
})
