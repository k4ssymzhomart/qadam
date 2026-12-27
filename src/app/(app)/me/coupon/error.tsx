'use client'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, useSyncExternalStore, useTransition, type ReactNode } from 'react'
import { QRCard } from '@/components/qr/qr-card'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { Tag } from '@/components/ui/tag'
import { useErrorReport } from '@/features/analytics/use-error-report'
import { parseSavedCoupon, readSavedCoupon } from '@/features/launch/saved-coupon'
import { formatMoment } from '@/features/launch/time'
import type { SavedCoupon } from '@/features/launch/types'

const noChanges = () => () => {}

/**
 * The coupon could not be read: then the copy on this phone is shown, as it is without network (docs/04 §5.10 item 6). The
 * scanner decides whether it is still good.
 */
export default function CouponError({ error, retry }: { error: unknown; retry: () => void }) {
  const common = useTranslations('common')
  const errors = useTranslations('errors')
  const slug = useSearchParams().get('c')
  const [pending, start] = useTransition()
  useErrorReport(error)
  const raw = useSyncExternalStore<string | null | undefined>(
    noChanges,
    () => readSavedCoupon(slug),
    () => undefined,
  )
  if (raw === undefined) return null
  const copy = parseSavedCoupon(raw)

  const again = (
    <Button variant="white" block loading={pending} onClick={() => start(retry)}>
      {common('retry')}
    </Button>
  )
  if (copy) return <SavedCard copy={copy}>{again}</SavedCard>
  return (
    <div data-testid="coupon-error" className="my-auto flex w-full flex-col items-center gap-6 text-center">
      <Art name="lifering" size={212} priority />
      <div className="flex w-full flex-col gap-3">
        <h1 className="text-title-l">{errors('serverTitle')}</h1>
        <p className="text-body">{errors('serverBody')}</p>
      </div>
      {again}
    </div>
  )
}

function SavedCard({ copy, children }: { copy: SavedCoupon; children: ReactNode }) {
  const t = useTranslations('launch.coupon')
  const common = useTranslations('common')
  const { first_name: firstName, grade } = copy.holder
  const [now] = useState(() => new Date())
  const until = formatMoment(copy.redeem_ends_at, now)
  return (
    <div data-testid="coupon-saved" className="flex w-full flex-col items-center gap-5 text-center">
      <QRCard
        state="offlineCached"
        size={264}
        svg={copy.qr_svg}
        alt={t('qrAlt')}
        header={
          <div className="flex w-full max-w-66 flex-col items-center gap-1">
            <h1 className="text-small-strong text-muted">{t('title')}</h1>
            <p className="max-w-full text-body-strong wrap-break-word">{copy.prize_label}</p>
          </div>
        }
        code={
          <>
            <span className="text-label tracking-normal text-muted">{t('codeLabel')}</span> {copy.short_code}
          </>
        }
        holder={grade ? t('holder', { firstName, grade: common('gradeLabel', { grade }) }) : firstName}
        footer={
          until && (
            <p className="max-w-66 text-small text-muted">
              {t('validUntil', { time: until, location: copy.redeem_location }).replace(/[\s·]+$/, '')}
            </p>
          )
        }
        data-testid="coupon-saved-qr"
      />
      <Tag tone="onViolet" glyph="wifi-off" label={t('offline')} data-testid="coupon-offline-banner" />
      {children}
    </div>
  )
}
