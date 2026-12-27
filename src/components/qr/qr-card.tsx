import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { Glyph } from '@/components/ui/glyph'
import { Skeleton } from '@/components/ui/skeleton'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { QrSvg } from './qr-svg'

type QRCardProps = {
  state?: 'active' | 'used' | 'offlineCached' | 'loading'
  size?: 240 | 264 | 320
  /** From `renderQrSvg` (or the copy this phone saved of it); anything else is not rendered */
  svg?: string
  /** Defaults to «QR-код участника»; a coupon says so (docs/02 §4.10) */
  alt?: string
  /** The typed form of the code: coupons and certificates */
  code?: ReactNode
  /** Whose code it is. Without `code` it takes the code's place. */
  holder?: ReactNode
  /** `used`: the ready line, «Погашен в 12:41» */
  usedAt?: ReactNode
  /** `used`: a picture in place of the check (docs/02 §7.25) */
  usedArt?: ArtName
  /** Over the QR: what it is for */
  header?: ReactNode
  /** Under the holder: until when, and where */
  footer?: ReactNode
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
  usedArt,
  header,
  footer,
  className,
  'data-testid': testId,
}: QRCardProps) {
  const t = useTranslations('volunteer.qr')
  let square: ReactNode = null
  if (state === 'loading') {
    square = <Skeleton variant="card" cardHeight={size} className="w-full" />
  } else if (state === 'used') {
    square = (
      <div className="col-start-1 row-start-1 flex flex-col items-center justify-center gap-3 rounded-field bg-mist p-4">
        {usedArt ? <Art name={usedArt} size={124} priority /> : <Glyph name="check" width={48} height={48} />}
        {usedAt && <div className="text-body-strong">{usedAt}</div>}
      </div>
    )
  } else {
    square = <QrSvg svg={svg} alt={alt ?? t('alt')} data-testid={testId} />
  }

  return (
    <div
      data-state={state}
      className={cn(
        'flex w-fit max-w-full flex-col items-center gap-2 rounded-card bg-white p-5 text-center text-ink',
        className,
      )}
    >
      {header}
      {/* Smaller on a 320 px phone rather than wider than the card. The used square grows with its words. */}
      <div
        className={cn(
          'max-w-full',
          state === 'used'
            ? 'grid grid-cols-1 before:col-start-1 before:row-start-1 before:aspect-square before:self-start'
            : 'aspect-square',
          SIZE[size],
        )}
      >
        {square}
      </div>
      {code && <p className="max-w-full text-heading tracking-code tabular-nums">{code}</p>}
      {holder && (
        <p
          data-testid={testId && `${testId}-holder`}
          className={cn('max-w-full wrap-break-word', code ? 'text-body-strong' : 'text-heading')}
        >
          {holder}
        </p>
      )}
      {state === 'offlineCached' && <p className="text-small text-muted">{t('savedOnPhone')}</p>}
      {footer}
    </div>
  )
}
