// @vitest-environment node
import { createRequire } from 'node:module'
import type { ReactElement } from 'react'
import { renderToReadableStream, type RenderToReadableStreamOptions } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { LaunchFormAction } from '@/features/launch/components/use-launch-form'
import { inAppStatus } from '@/features/launch/inapp'
import type { ClaimResult, LaunchField, LaunchFormState } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { inIntl } from '../render'

// Three hundred phones on a school's Wi-Fi: the form goes before the scripts are there, and the server has to answer with
// the page itself (P6-S7). React puts the answer in only for a real reference to a server action, so these are real ones.
type Reference = { bind: (self: null, ...args: unknown[]) => LaunchFormAction }
const { createServerReference } = createRequire(import.meta.url)(
  'next/dist/compiled/react-server-dom-turbopack/client.node',
) as { createServerReference: (id: string) => Reference }

vi.mock('@/features/launch/go-actions', () => ({ claimNow: createServerReference('claim') }))
vi.mock('@/features/launch/legal-text', () => ({ readLegalText: async () => null }))
vi.mock('@/features/auth/actions', () => ({ signOut: vi.fn() }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ refresh: () => {} }),
}))
const { GoForm } = await import('@/features/launch/components/go-form')
const { LastStep } = await import('@/features/launch/components/last-step')
const { ClaimNow } = await import('@/features/launch/components/claim-now')

const MADE = '2026-12-28T06:00:00.000Z'
const CHROME = inAppStatus(
  'Mozilla/5.0 (Linux; Android 16; Pixel 7) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36',
)

type Posted = NonNullable<RenderToReadableStreamOptions['formState']>
async function html(ui: ReactElement, formState?: Posted): Promise<string> {
  const stream = await renderToReadableStream(inIntl(<ToastProvider>{ui}</ToastProvider>), {
    formState,
    signal: AbortSignal.timeout(4000), // bound in the wrong place the page never comes
    onError: () => {},
  })
  return new Response(stream).text()
}
/** The page that answers a form the browser has posted by itself */
async function answered(ui: () => ReactElement, id: string, state: LaunchFormState | ClaimResult): Promise<string> {
  const key = (await html(ui())).match(/name="\$ACTION_KEY" value="(\w+)"/)![1]!
  return html(ui(), [state, key, id, 1] as unknown as Posted)
}
const field = (page: string, name: string) => page.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`))![0]

const typed = { first_name: 'Аружан', last_name: '', grade: '9', accept_terms: false }
const missing = (first: LaunchField, ...more: LaunchField[]) => ({
  field: first,
  key: 'launch.profile.errRequired',
  more: more.map((field) => ({ field, key: 'launch.profile.errRequired' })),
})

describe('a form posted without scripts is answered with the page', () => {
  it('the form of a guest: what is missing is said, what was typed stays', async () => {
    const page = await answered(
      () => (
        <GoForm
          action={createServerReference('start').bind(null, 'binom')}
          slug="binom"
          made={MADE}
          school="BINOM"
          agent={CHROME}
          error={null}
        >
          <h1>words</h1>
        </GoForm>
      ),
      'start',
      { values: typed, error: missing('last_name', 'accept_terms') },
    )
    expect(page).toContain(ru.launch.profile.errRequired)
    expect(page).toContain(ru.launch.profile.errConsent)
    expect(field(page, 'first_name')).toContain('value="Аружан"')
    expect(field(page, 'last_name')).toContain('aria-invalid="true"')
  })

  it('«Последний шаг»: the same', async () => {
    const page = await answered(
      () => (
        <LastStep
          action={createServerReference('last').bind(null, 'binom')}
          slug="binom"
          made={MADE}
          school="BINOM"
          firstName="Дана"
          lastName="Ахметова"
          account="Дана"
          ribbon={null}
        />
      ),
      'last',
      { values: typed, error: missing('last_name') },
    )
    expect(page).toContain(ru.launch.profile.errRequired)
    expect(field(page, 'first_name')).toContain('value="Аружан"')
  })

  const claiming = (answer: ClaimResult) =>
    answered(
      () => (
        <ClaimNow slug="binom" serverNow={MADE} opensAt={null} values={{ ...values, time: '11:00' }} account={null} />
      ),
      'claim',
      answer,
    )
  const values = { slug: 'binom', school: 'BINOM', max: 300, time: null, email: null }
  const button = (page: string) => page.match(/<button[^>]*type="submit"[^>]*>/)?.[0]

  it('«Готовим купон…»: the refusal', async () => {
    const page = await claiming({ retry: false, state: 'out_of_stock', values })
    expect(page).toContain('data-state="out_of_stock"')
    expect(button(page)).toBeUndefined()
  })

  it('«Готовим купон…» and a busy server: said so, and the button is there to ask again', async () => {
    const page = await claiming({ retry: true })
    expect(page).toContain(ru.launch.go.busy)
    expect(button(page)).toContain('animate-fade-in')
    expect(button(page)).not.toContain('invisible')
  })
})
