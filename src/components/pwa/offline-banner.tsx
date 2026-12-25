'use client'
import { useTranslations } from 'next-intl'
import { Glyph } from '@/components/ui/glyph'
import { useOnline } from './use-online'

/**
 * Ink strip shown only while offline (docs/02 §5.4.9). Sticky under the header. The status region stays mounted,
 * empty and boxless, while online, so screen readers announce the strip when the network drops.
 */
export function OfflineBanner({ preview = false }: { /** /dev/ui only: render while online */ preview?: boolean }) {
  const t = useTranslations('ui')
  const online = useOnline()
  const shown = preview || !online
  return (
    <div
      role="status"
      data-testid={preview ? 'offline-banner-preview' : 'offline-banner'}
      data-surface={shown ? 'ink' : undefined}
      className={
        shown
          ? 'sticky top-0 z-(--z-sticky) flex min-h-9 items-center justify-center gap-2 bg-ink px-page pt-(--safe-top) text-label text-white'
          : undefined
      }
    >
      {shown && (
        <>
          <Glyph name="wifi-off" size={16} />
          {t('offline')}
        </>
      )}
    </div>
  )
}
