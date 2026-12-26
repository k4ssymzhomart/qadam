import Link from 'next/link'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { RepsPattern } from './reps-pattern'

export type CardTone = 'mist' | 'white' | 'lilac' | 'violet'
type QuietZone = 'bottom' | 'start' | 'end' | 'center'

/**
 * For a title link the caller renders inside an `interactive` card (when the `title` + `href` props do not fit the
 * layout): stretches the link over the whole card and draws its focus ring there, inset so it also shows on violet
 * (docs/02 §5.6.1). Buttons and links inside the card sit above it with `relative z-10`.
 */
export const CARD_LINK =
  "after:absolute after:inset-0 after:rounded-(--card-radius) after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-(--focus)"

/**
 * A title that is cut after two lines: after three on a phone of 320 px (17rem), nowhere with text at 200 % (14rem).
 * `text-wrap`: headings are balanced (globals.css), and Safari would then end the last line after its first letter.
 */
export const CARD_TITLE = 'line-clamp-2 text-wrap @max-[17rem]:line-clamp-3 @max-[14rem]:line-clamp-none'

/** For a mist card: from 1200 px, where pages are mist, it turns white, unless `data-surface="white"` is around it. */
export const CARD_ON_MIST =
  'lg:not-in-data-[surface=white]:bg-white lg:not-in-data-[surface=white]:hover:bg-white lg:not-in-data-[surface=white]:hover:ring-1 lg:not-in-data-[surface=white]:hover:ring-line lg:not-in-data-[surface=white]:hover:ring-inset'

const TONE: Record<CardTone, string> = {
  mist: 'bg-mist',
  white: 'bg-white',
  lilac: 'bg-lilac',
  violet: 'isolate overflow-hidden bg-violet text-white',
}
// docs/02 §5.6.1. Lilac is not listed there: it takes the white card's inset ring in lilac-2, because a lilac-2 fill
// would drop `muted` text to 4.20:1 (§2.4).
const HOVER: Record<CardTone, string> = {
  mist: 'hover:bg-line',
  white: 'hover:ring-1 hover:ring-inset hover:ring-line',
  lilac: 'hover:ring-1 hover:ring-inset hover:ring-lilac-2',
  violet: 'hover:bg-violet-press',
}
const PADDING = { 18: 'p-4.5', 24: 'p-6', 32: 'p-8' } as const
// --card-radius lets CARD_LINK round its overlay (and focus ring) like the card.
const RADIUS = {
  card: 'rounded-card [--card-radius:var(--radius-card)]',
  sheet: 'rounded-sheet [--card-radius:var(--radius-sheet)]',
} as const

type Own = {
  /** mist on white pages (default) · white on mist pages · lilac: notices, promos, team calls · violet: white text */
  tone?: CardTone
  padding?: 18 | 24 | 32
  radius?: 'card' | 'sheet'
  /** The whole card is one link: give `title` + `href`, or render a child link with `CARD_LINK` */
  interactive?: boolean
  /** Reps pattern scale, violet only (default `sm`) */
  pattern?: 'sm' | 'md' | 'lg'
  /** Pattern quiet zone under small text, violet only; `true` = bottom */
  quiet?: boolean | QuietZone
  /** Card title (`text-heading`); with `href` it becomes the link (stretched when `interactive`) */
  title?: ReactNode
  href?: string
  titleAs?: 'h2' | 'h3'
  as?: 'div' | 'article' | 'section' | 'li'
  className?: string
  children?: ReactNode
}
export type CardProps = Own & Omit<HTMLAttributes<HTMLElement>, keyof Own>

/** Fammy card (docs/02 §5.6.1): separated by fill, never by shadow. Never nest an interactive card in a link. */
export function Card({
  tone = 'mist',
  padding = 18,
  radius = 'card',
  interactive = false,
  pattern = 'sm',
  quiet = false,
  title,
  href,
  titleAs: Title = 'h3',
  as: Root = 'div',
  className,
  children,
  ...rest
}: CardProps) {
  const violet = tone === 'violet'
  return (
    <Root
      data-surface={violet ? 'violet' : undefined}
      className={cn(
        'relative flex flex-col gap-3.5',
        TONE[tone],
        PADDING[padding],
        RADIUS[radius],
        interactive && [
          'transition-[background-color,box-shadow,scale] duration-(--dur-fast) ease-standard',
          'motion-safe:has-[a:active]:scale-[.99]',
          HOVER[tone],
        ],
        className,
      )}
      {...rest}
    >
      {violet && <RepsPattern scale={pattern} quiet={quiet === true ? 'bottom' : quiet || 'none'} />}
      {title !== undefined && (
        <Title className="text-heading">
          {href !== undefined ? (
            <Link href={href} className={interactive ? CARD_LINK : 'underline-offset-4 hover:underline'}>
              {title}
            </Link>
          ) : (
            title
          )}
        </Title>
      )}
      {children}
    </Root>
  )
}
