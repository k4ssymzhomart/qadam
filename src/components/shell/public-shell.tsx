import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { OfflineBanner } from '@/components/pwa/offline-banner'
import { SkipLink } from '@/components/ui/skip-link'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { cn } from '@/lib/cn'
import { LanguageSwitcher } from './language-switcher'
import { PublicTopBar } from './public-top-bar'

type PublicShellProps = {
  /** `fromTablet`: no top bar below 768 px (the portal's hero carries the logo and the switcher) */
  topBar?: 'always' | 'fromTablet'
  cta?: 'signIn' | 'cabinet' | 'none'
  children: ReactNode
}

/** Public pages (docs/02 §6.9): PublicTopBar, main, and the footer; no rail, no tab bar. */
export function PublicShell({ topBar = 'always', cta = 'signIn', children }: PublicShellProps) {
  const tPortal = useTranslations('portal')
  const tCommon = useTranslations('common')
  const footerLink = 'inline-flex min-h-11 items-center hover:text-ink hover:underline'
  return (
    <ToastProvider>
      <SkipLink />
      <OfflineBanner />
      <PublicTopBar
        cta={cta}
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
