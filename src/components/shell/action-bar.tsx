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
  // Toasts stand above the bar, whatever its height (toast.tsx)
  useEffect(() => {
    const el = bar.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const { style } = document.documentElement
    const ro = new ResizeObserver(() => style.setProperty('--actionbar-h', `${el.offsetHeight}px`))
    ro.observe(el, { box: 'border-box' })
    return () => {
      ro.disconnect()
      style.removeProperty('--actionbar-h')
    }
  }, [])
  return (
    <>
      <div
        ref={bar}
        data-testid="action-bar"
        className={cn(
          'sticky bottom-0 z-(--z-nav) flex min-h-actionbar flex-col gap-3 bg-white px-page pt-4 pb-[calc(1rem+var(--safe-bottom))]',
          'md:static md:z-auto md:px-0 md:pb-4',
          secondary && layout === 'stack' && 'min-h-[7.125rem] pt-3 md:min-h-0',
          stuck && 'border-t border-line md:border-t-0',
          className,
        )}
        {...rest}
      >
        {note && <p className="text-small text-muted">{note}</p>}
        {layout === 'split' ? (
          <div className="grid grid-cols-2 gap-3">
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
