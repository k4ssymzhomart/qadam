import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// docs/03 §19.5 + P1 §9.3. Fixtures and the server read the same values from .env.local.
if (existsSync('.env.local')) process.loadEnvFile('.env.local')

// `@screens` specs write docs/screens/<phase>/ and run only on demand: SCREENS=1 pnpm test:e2e
const screens = Boolean(process.env.SCREENS)

// Default 3000 (CI). Locally another app may hold 3000: E2E_PORT=3100 pnpm test:e2e (never reuse a foreign server).
const port = Number(process.env.E2E_PORT ?? 3000)
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  grep: screens ? /@screens/ : undefined,
  grepInvert: screens ? undefined : /@screens/,
  use: {
    baseURL,
    // The app's default language; specs that test other languages set a cookie or their own context.
    locale: 'ru-RU',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'Mobile Chrome', use: { ...devices['Pixel 7'] } },
    { name: 'Mobile Safari', use: { ...devices['iPhone 14'] } },
    { name: 'Desktop Chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    // `next start` closes a connection after a few idle seconds, and WebKit then loses the POST it sends on it.
    command: `pnpm build && pnpm start --port ${port} --keepAliveTimeout 120000`,
    // The default 60 s would also have to cover `next build` on a cold runner.
    url: baseURL,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    // Build-time test flags only (later phases add theirs here, never on Vercel).
    env: {
      NEXT_PUBLIC_E2E: '1',
      // A bot that exists nowhere (P7 §9.3): the buttons appear, the webhook checks its secret, and with this token nothing is sent
      TELEGRAM_BOT_INFO: '{"id":1,"is_bot":true,"first_name":"Qadam","username":"qadam_e2e_bot"}',
      TELEGRAM_BOT_TOKEN: '123456:E2E',
      TELEGRAM_WEBHOOK_SECRET: 'e2e-secret',
    },
  },
})
