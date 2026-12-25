'use client'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/ui/logo'
import { cn } from '@/lib/cn'
import { LanguageSwitcher } from './language-switcher'

type PublicTopBarProps = {
  tone?: 'white' | 'overViolet'
  /** desktop (≥ 1200) text links, e.g. «Витрина», «Проверить грамоту» */
  links?: { href: string; label: string }[]
  /** «Войти» · «В кабинет» · none on the portal (the form is on the page) */
  cta: 'signIn' | 'cabinet' | 'none'
  /** «В кабинет»: the signed-in person's role home */
  cabinetHref?: string
  className?: string
}

/** Fammy top bar for public pages (docs/02 §5.3.5): compact switcher below 1200 px, links + inline switcher above. */
export function PublicTopBar({ tone = 'white', links = [], cta, cabinetHref = '/home', className }: PublicTopBarProps) {
  const tAuth = useTranslations('auth')
  const tCommon = useTranslations('common')
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const overViolet = tone === 'overViolet' && !scrolled
  const ctaButton = (size: 'sm' | 'md') =>
    cta === 'none' ? null : (
      <Button href={cta === 'signIn' ? '/login' : cabinetHref} size={size} variant={overViolet ? 'white' : 'ink'}>
        {cta === 'signIn' ? tAuth('signIn') : tCommon('cabinet')}
      </Button>
    )

  return (
    <header
      data-testid="public-top-bar"
      data-surface={overViolet ? 'violet' : undefined}
      className={cn(
        'sticky top-0 z-(--z-sticky) pt-(--safe-top) transition-colors duration-(--dur-fast)',
        overViolet ? 'bg-transparent text-white' : 'bg-white text-ink',
        scrolled && !overViolet && 'border-b border-line',
        className,
      )}
    >
      <div className="mx-auto flex min-h-14 max-w-landing flex-wrap items-center gap-x-2 px-page lg:min-h-20 lg:gap-8 lg:px-page-lg">
        <Logo size="md" tone={overViolet ? 'light' : 'dark'} href="/" />
        {links.length > 0 && (
          <nav className="hidden items-center gap-8 lg:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'inline-flex min-h-11 items-center text-label hover:underline',
                  overViolet ? 'text-white' : 'text-ink',
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex min-w-0 flex-[1_1_9.5rem] flex-wrap items-center justify-end gap-x-2 gap-y-1 lg:gap-x-4">
          <LanguageSwitcher variant="compact" tone={overViolet ? 'onViolet' : 'onWhite'} className="lg:hidden" />
          <LanguageSwitcher variant="inline" tone={overViolet ? 'onViolet' : 'onWhite'} className="hidden lg:flex" />
          {/* its label takes two lines before the row does */}
          <span className="max-w-max flex-1 lg:hidden">{ctaButton('sm')}</span>
          <span className="hidden lg:inline-flex">{ctaButton('md')}</span>
        </div>
      </div>
    </header>
  )
}
