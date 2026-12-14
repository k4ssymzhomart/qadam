'use client'
import { useTranslations } from 'next-intl'
import { Glyph } from '@/components/ui/glyph'
import { useOnline } from './use-online'

/** Ink strip shown only while offline (docs/02 §5.4.9). Sticky under the header. */
export function OfflineBanner({ preview = false }: { /** /dev/ui only: render while online */ preview?: boolean }) {
  const t = useTranslations('ui')
  const online = useOnline()
  if (online && !preview) return null
  return (
    <div
      role="status"
      data-testid={preview ? 'offline-banner-preview' : 'offline-banner'}
      data-surface="ink"
      className="sticky top-0 z-(--z-sticky) flex min-h-9 items-center justify-center gap-2 bg-ink px-page pt-(--safe-top) text-label text-white"
    >
      <Glyph name="wifi-off" size={16} />
      {t('offline')}
    </div>
  )
}
