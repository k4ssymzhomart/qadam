'use client'
import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

type ActionBarProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  /** one `Button size="lg" block` */
  primary: ReactNode
  secondary?: ReactNode
  layout?: 'stack' | 'split'
  /** A small line above the buttons */
  note?: ReactNode
}

/**
 * Room for what gets the focus: above the bar, not behind it (WCAG 2.4.11). globals.css knows the tab bar only.
 * Safari scrolls to the words in a field, which end up to 18 px above its edge: 20 px keep the whole field in sight.
 */
const CLEAR_OF_BAR = 'calc(max(var(--tabbar-h), var(--actionbar-h, 0px)) + 20px)'

/** Sticky bottom action block (docs/02 §5.3.2); inline from 768 px. Gains a top hairline when content runs under it. */
export function ActionBar({ primary, secondary, layout = 'stack', note, className, ...rest }: ActionBarProps) {
  const bar = useRef<HTMLDivElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const el = sentinel.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setStuck(!entry?.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  // Toasts (toast.tsx) and what gets the focus stand above the bar, whatever its height
  useEffect(() => {
    const el = bar.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const { style } = document.documentElement
    const measure = () => {
      style.setProperty('--actionbar-h', `${el.offsetHeight}px`)
      const sticks = getComputedStyle(el).position === 'sticky'
      style.setProperty('scroll-padding-bottom', sticks ? CLEAR_OF_BAR : null)
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el, { box: 'border-box' })
    window.addEventListener('resize', measure) // whether it sticks can change without its size
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      style.removeProperty('--actionbar-h')
      style.removeProperty('scroll-padding-bottom')
    }
  }, [])
  return (
    <>
      <div
        ref={bar}
        data-testid="action-bar"
        className={cn(
          '@container sticky bottom-0 z-(--z-nav) flex min-h-actionbar flex-col gap-3 bg-white px-page pt-4 pb-[calc(1rem+var(--safe-bottom))]',
          '@max-[16rem]:*:hyphens-auto', // very large text on a phone: the longest words of the buttons fit no line
          'md:static md:z-auto md:px-0 md:pb-4',
          // A low window (a phone on its side, a zoomed page, very large text): the bar would leave a strip to read in
          '[@media(max-height:30rem)]:static',
          secondary && layout === 'stack' && 'min-h-[7.125rem] pt-3 md:min-h-0',
          stuck && 'border-t border-line md:border-t-0 [@media(max-height:30rem)]:border-t-0',
          className,
        )}
        {...rest}
      >
        {note && <p className="text-small text-muted">{note}</p>}
        {layout === 'split' ? (
          // `rem` grows with the reader's text size: from about 125 % on a phone the words no longer fit side by side
          <div className="grid grid-cols-2 gap-3 @max-[20rem]:grid-cols-1">
            {secondary}
            {primary}
          </div>
        ) : (
          <>
            {primary}
            {secondary}
          </>
        )}
      </div>
      <div ref={sentinel} aria-hidden="true" className="h-px" />
    </>
  )
}
