import { expect, test } from '@playwright/test'
import { signIn } from './fixtures/sign-in'
import { createStudent, service } from './fixtures/users'
import { hydrated } from './helpers'

// P2 hand-overs to P5 and P7 · G3, F1.1: opening the app counts once a day; an iPhone gets the install row.
test('opening /home records the day and app_opened', async ({ page }) => {
  const started = new Date().toISOString()
  const student = await createStudent()
  await signIn(page, student)
  await expect(page.getByTestId('student-home')).toBeVisible()
  const today = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10) // Asia/Almaty
  await expect
    .poll(async () => (await service.from('activity_days').select('day, role').eq('user_id', student.id)).data)
    .toEqual([{ day: today, role: 'student' }])
  await expect
    .poll(async () => {
      const { count } = await service
        .from('analytics_events')
        .select('id', { count: 'exact', head: true })
        .eq('event', 'app_opened')
        .gte('created_at', started)
      return count
    })
    .toBeGreaterThan(0)
})

test('/me offers the installation in Safari on an iPhone', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'webkit' || !isMobile, 'iPhone only')
  await signIn(page, await createStudent())
  await page.goto('/me')
  await hydrated(page)
  await expect(page.getByTestId('me-install').getByTestId('install-action')).toBeVisible()
})
