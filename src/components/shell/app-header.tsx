'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconButton } from '@/components/ui/icon-button'
import { Logo } from '@/components/ui/logo'
import { HeaderEnd } from '@/components/ui/skip-link'
import { StepProgress } from '@/components/ui/step-progress'
import { cn } from '@/lib/cn'
import { LanguageSwitcher } from './language-switcher'
import { NotificationBell } from './notification-bell'
import { SearchButton } from './search-entry'

type AppHeaderProps = {
  variant: 'root' | 'pushed' | 'focused'
  /** The page title: the large `h1` under root and pushed bars, the header's name in focused flows. */
  title: string
  tone?: 'white' | 'violet'
  /** The page turns mist from 1200 px (§6.6): so does the bar */
  onMist?: boolean
  /** pushed / focused: an href, `true` for history back (`homeHref` when the visit began here), a handler inside a flow, or `false` for no button */
  back?: string | boolean | (() => void)
  /** focused: close instead of back; a handler when something typed would be lost */
  close?: string | (() => void)
  /** pushed: ≤ 2 IconButtons */
  actions?: ReactNode
  /** root, gallery only: fixes the unread dot, which otherwise follows the reader's own notifications */
  bellBadge?: boolean
  /** root: a settings IconButton in place of the language pill (Profile, docs/02 §7.14) */
  settings?: { href: string; label: string }
  /** root from 768 px: page actions beside the title */
  desktopActions?: ReactNode
  /** hero roots (Home, Profile): the h1 sits in the words block instead */
  hideTitle?: boolean
  /** pushed with `hideTitle`: the bar names the screen from the start, the h1 names what is on it (a review, docs/02 §7.18) */
  titleInBar?: boolean
  /** focused: the step dashes */
  progress?: { total: number; current: number }
  /** home of the logo link */
  homeHref?: string
}

/** Fammy header/nav (docs/02 §5.3.1, P1 §6.3): 44 tall + safe area, sticky; the large title is the page h1. */
export function AppHeader({
  variant,
  title,
  tone = 'white',
  onMist,
  back,
  close,
  actions,
  bellBadge,
  settings,
  desktopActions,
  hideTitle,
  titleInBar,
  progress,
  homeHref = '/',
}: AppHeaderProps) {
  const t = useTranslations('ui')
  const router = useRouter()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [scrolled, setScrolled] = useState(false)
  const [titleHidden, setTitleHidden] = useState(false)

  useEffect(() => {
    const threshold = tone === 'violet' ? 200 : 0 // violet bars turn white once the hero leaves
    const onScroll = () => setScrolled(window.scrollY > threshold)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [tone])

  useEffect(() => {
    const el = titleRef.current
    if (variant !== 'pushed' || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setTitleHidden(!entry?.isIntersecting), {
      rootMargin: '-44px 0px 0px 0px',
    })
    io.observe(el)
    return () => io.disconnect()
  }, [variant])

  const onViolet = tone === 'violet' && !scrolled
  const glyphVariant = onViolet ? 'onViolet' : 'plain'
  const backButton = (href: AppHeaderProps['back'], glyph: 'back' | 'close', label: string) =>
    href === true || typeof href === 'function' ? (
      <IconButton
        glyph={glyph}
        label={label}
        variant={glyphVariant}
        onClick={() => {
          if (typeof href === 'function') href()
          else if (window.history.length > 1) router.back()
          else router.push(homeHref)
        }}
      />
    ) : href ? (
      <IconButton glyph={glyph} label={label} variant={glyphVariant} href={href} />
    ) : null

  return (
    <>
      <header
        data-testid="app-header"
        aria-label={variant === 'focused' ? title : undefined}
        data-surface={onViolet ? 'violet' : undefined}
        className={cn(
          '@container sticky top-0 z-(--z-sticky) flex min-h-header items-center gap-2 px-3 pt-(--safe-top) transition-colors duration-(--dur-fast)',
          onViolet ? 'bg-transparent text-white' : 'bg-white text-ink',
          onMist && 'lg:bg-mist',
          scrolled && !onViolet && 'border-b border-line',
          variant === 'root' && 'md:hidden',
        )}
      >
        {variant === 'root' && (
          <>
            <Logo size="sm" tone={onViolet ? 'light' : 'dark'} href={homeHref} className="px-1" />
            {/* With large text the buttons keep the width of a finger, so that all of them stay on the bar */}
            <div className="ml-auto flex items-center gap-1 @max-[15rem]:gap-0 @max-[15rem]:[&>a]:w-[44px]">
              <SearchButton variant={glyphVariant} />
              <NotificationBell variant={glyphVariant} unread={bellBadge} />
              {settings ? (
                <IconButton glyph="settings" label={settings.label} variant={glyphVariant} href={settings.href} />
              ) : (
                <LanguageSwitcher variant="compact" tone={onViolet ? 'onViolet' : 'onWhite'} />
              )}
            </div>
          </>
        )}
        {variant === 'pushed' && (
          <>
            {backButton(back ?? true, 'back', t('back'))}
            <span
              aria-hidden={!titleInBar || undefined}
              className={cn(
                'min-w-0 flex-1 text-center text-body-strong transition-opacity duration-(--dur-fast)',
                titleInBar || titleHidden ? 'opacity-100' : 'opacity-0',
                // Said nowhere else, so it is never cut off. The actions from 1200 px are wide: nothing would be the middle
                titleInBar ? 'wrap-break-word @max-[16rem]:hyphens-auto lg:text-start' : 'truncate',
              )}
            >
              {title}
            </span>
            <div className="flex min-w-11 items-center justify-end gap-1">{actions}</div>
          </>
        )}
        {variant === 'focused' && (
          <>
            {close ? backButton(close, 'close', t('close')) : backButton(back ?? true, 'back', t('back'))}
            {progress && (
              <StepProgress
                total={progress.total}
                current={progress.current}
                tone={onViolet ? 'onViolet' : 'onWhite'}
                className="mr-3 flex-1"
              />
            )}
          </>
        )}
        <HeaderEnd />
      </header>
      {variant !== 'focused' && !hideTitle && (
        <div className="@container flex items-end justify-between gap-4 px-page pb-2 pt-2 md:pt-8 lg:px-page-lg lg:pt-10">
          <h1 ref={titleRef} className="min-w-0 text-title @max-[16rem]:hyphens-auto lg:text-title-xl">
            {title}
          </h1>
          {variant === 'root' && desktopActions && (
            <div className="hidden items-center gap-3 md:flex">{desktopActions}</div>
          )}
        </div>
      )}
    </>
  )
}
