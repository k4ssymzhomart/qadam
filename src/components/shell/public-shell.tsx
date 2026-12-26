import Link from 'next/link'
import { unstable_rethrow } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { OfflineBanner } from '@/components/pwa/offline-banner'
import { SkipLink } from '@/components/ui/skip-link'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { DeviceOwner } from '@/features/auth/components/device-owner'
import { roleHome } from '@/lib/auth/routes'
import { getViewer } from '@/lib/auth/viewer'
import { cn } from '@/lib/cn'
import { LanguageSwitcher } from './language-switcher'
import { PublicTopBar } from './public-top-bar'

type PublicShellProps = {
  /** `fromTablet`: no top bar below 768 px (the portal's hero carries the logo and the switcher) */
  topBar?: 'always' | 'fromTablet'
  /** `auto`: «Войти», or «В кабинет» when signed in · `none`: the portal, whose form is on the page */
  cta?: 'auto' | 'none'
  children: ReactNode
}

/** A public page never fails because the profile could not be read: it then looks signed out. */
async function publicViewer() {
  try {
    return await getViewer()
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}

/** Public pages (docs/02 §6.9): PublicTopBar, main, and the footer; no rail, no tab bar. */
export async function PublicShell({ topBar = 'always', cta = 'auto', children }: PublicShellProps) {
  const [tPortal, tCommon] = await Promise.all([getTranslations('portal'), getTranslations('common')])
  const viewer = cta === 'none' ? null : await publicViewer()
  const footerLink = 'inline-flex min-h-11 min-w-11 items-center hover:text-ink hover:underline'
  return (
    <ToastProvider>
      {viewer && <DeviceOwner viewerId={viewer.id} />}
      <SkipLink />
      <OfflineBanner />
      <PublicTopBar
        cta={cta === 'none' ? 'none' : viewer ? 'cabinet' : 'signIn'}
        cabinetHref={viewer ? roleHome(viewer) : undefined}
        links={[
          { href: '/explore', label: tCommon('showcase') },
          { href: '/verify', label: tCommon('verify') },
        ]}
        className={cn(topBar === 'fromTablet' && 'max-md:hidden')}
      />
      <main id="main" className="min-h-[60dvh]">
        {children}
      </main>
      <footer className="border-t border-line text-small text-muted">
        <div className="mx-auto flex max-w-landing flex-wrap items-center gap-x-6 gap-y-1 px-page py-8 lg:px-page-lg">
          <Link href="/privacy" className={footerLink}>
            {tPortal('privacy')}
          </Link>
          <Link href="/terms" className={footerLink}>
            {tPortal('terms')}
          </Link>
          <Link href="/verify" className={footerLink}>
            {tCommon('verify')}
          </Link>
          <LanguageSwitcher variant="inline" />
          <span className="md:ml-auto">{tCommon('pilot')}</span>
        </div>
      </footer>
      <Toaster placement="bottom" />
    </ToastProvider>
  )
}
