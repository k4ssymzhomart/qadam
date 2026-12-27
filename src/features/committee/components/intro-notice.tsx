'use client'
import { useTranslations } from 'next-intl'
import { useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { cn } from '@/lib/cn'

const KEY = 'qadam:committee:intro'
const never = () => () => {}

function wasRead(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== null
  } catch {
    return false // the browser blocks the storage: it is shown at every visit
  }
}

type IntroNoticeProps = {
  /** The button leaves with the notice: where the keyboard goes on */
  onRead: () => void
  /** Layout only */
  className?: string
}

/** What a committee sees and that every view is written down (docs/02 §7.21) [N9], until it is read once on this device. */
export function IntroNotice({ onRead, className }: IntroNoticeProps) {
  const t = useTranslations('committee')
  const tIntro = useTranslations('onboarding.committee')
  // Only the device knows, so the notice is not in the HTML
  const running = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
  const [read, setRead] = useState(false)
  if (!running || read || wasRead()) return null

  return (
    <div className={cn('@container', className)}>
      <Notice
        tone="info"
        art="scales"
        // Text at 200 % on a phone: the words go under the picture
        className="@max-[14rem]:flex-col @max-[14rem]:hyphens-auto"
        action={
          <Button
            variant="white"
            tone="onLilac"
            size="md"
            onClick={() => {
              try {
                window.localStorage.setItem(KEY, '1')
              } catch {
                /* only for this visit then */
              }
              onRead()
              setRead(true)
            }}
            data-testid="committee-intro-close"
          >
            {tIntro('gotIt')}
          </Button>
        }
        data-testid="committee-intro"
      >
        {t('intro')}
      </Notice>
    </div>
  )
}
