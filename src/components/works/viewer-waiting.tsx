'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/cn'

/** The focus starts at the control of a viewer that never goes away, and waits there when the pressed one does. */
export const focusStaying = (from: Element) =>
  from.closest('[data-viewer]')?.querySelector<HTMLElement>('[data-stays]')?.focus()

type WaitingProps = { failed: boolean; onRetry: () => void; className?: string }

/** In place of a file that is on its way, or that did not come. */
export function Waiting({ failed, onRetry, className }: WaitingProps) {
  const t = useTranslations('projects.files')
  const tUi = useTranslations('ui')
  return (
    <div className={cn('m-auto flex flex-col items-center gap-4 p-6 text-center', className)}>
      {failed ? (
        <>
          <p role="alert" className="text-body">
            {t('previewFailed')}
          </p>
          <Button
            variant="white"
            size="md"
            onClick={(event) => {
              focusStaying(event.currentTarget) // this button goes away
              onRetry()
            }}
          >
            {tUi('retry')}
          </Button>
        </>
      ) : (
        <Spinner tone="onColor" />
      )}
    </div>
  )
}
