import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Glyph } from '@/components/ui/glyph'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/cn'

type QRCardProps = {
  state?: 'active' | 'used' | 'offlineCached' | 'loading'
  size?: 240 | 264 | 320
  /** From `renderQrSvg` (or the copy this phone saved of it); anything else is not rendered */
  svg?: string
  /** Defaults to «QR-код участника»; a coupon says so (docs/02 §4.10) */
  alt?: string
  /** The typed form of the code: coupons and certificates */
  code?: string
  /** Whose code it is. Without `code` it takes the code's place. */
  holder?: string
  /** `used`: the ready line, «Погашен в 12:41» */
  usedAt?: string
  className?: string
  'data-testid'?: string
}

const SIZE = { 240: 'w-60', 264: 'w-66', 320: 'w-80' } as const

/** A QR on a white card, for violet screens (docs/02 §5.7.7). A used code is never drawn again. */
export function QRCard({
  state = 'active',
  size = 264,
  svg,
  alt,
  code,
  holder,
  usedAt,
  className,
  'data-testid': testId,
}: QRCardProps) {
  const t = useTranslations('volunteer.qr')
  let square: ReactNode = null
  if (state === 'loading') {
    square = <Skeleton variant="card" cardHeight={size} className="w-full" />
  } else if (state === 'used') {
    square = (
      <div className="flex size-full flex-col items-center justify-center gap-3 rounded-field bg-mist p-4">
        <Glyph name="check" width={48} height={48} />
        {usedAt && <p className="text-body-strong">{usedAt}</p>}
      </div>
    )
  } else if (svg?.startsWith('<svg')) {
    // Our own server drew it from a token; no person's text is in it
    square = (
      <div role="img" aria-label={alt ?? t('alt')} data-testid={testId} dangerouslySetInnerHTML={{ __html: svg }} />
    )
  }

  return (
    <div
      data-state={state}
      className={cn(
        'flex w-fit max-w-full flex-col items-center gap-2 rounded-card bg-white p-5 text-center text-ink',
        className,
      )}
    >
      {/* smaller on a 320 px phone rather than wider than the card */}
      <div className={cn('aspect-square max-w-full', SIZE[size])}>{square}</div>
      {code && <p className="text-heading tracking-code whitespace-nowrap tabular-nums">{code}</p>}
      {holder && (
        <p
          data-testid={testId && `${testId}-holder`}
          className={cn('max-w-full wrap-break-word', code ? 'text-body-strong' : 'text-heading')}
        >
          {holder}
        </p>
      )}
      {state === 'offlineCached' && <p className="text-small text-muted">{t('savedOnPhone')}</p>}
    </div>
  )
}
