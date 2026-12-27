'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { QRCard } from '@/components/qr/qr-card'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { usePolling } from '@/lib/polling'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { checkTelegramLink, startTelegramLink } from '../actions'

const EVERY_MS = 3000
/** As long as the link works, counted from its arrival: the clock of the device may be wrong. */
const LASTS_MS = 10 * 60_000

/** On a phone the bot opens by itself while the browser still counts the tap. The link in the sheet is there in any case. */
function openOnPhone(url: string) {
  if (window.matchMedia('(pointer: coarse)').matches && navigator.userActivation?.isActive)
    window.open(url, '_blank', 'noopener,noreferrer')
}

/** Comes in place of the button that was waiting for the link, and takes its focus over. */
function OpenTelegram({ url }: { url: string }) {
  const t = useTranslations('settings.telegram')
  const tUi = useTranslations('ui')
  const place = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body) place.current?.querySelector('a')?.focus({ preventScroll: true })
  }, [])
  return (
    <div ref={place}>
      <Button href={url} target="_blank" rel="noopener noreferrer" block data-testid="tg-open">
        {t('openTelegram')}
        <VisuallyHidden> {tUi('newTab')}</VisuallyHidden>
      </Button>
    </div>
  )
}

/**
 * «Связать Telegram», the same from every screen (P7-S7): `start` for the tap, `sheet` beside what was tapped. The page asks
 * every three seconds whether «Start» was pressed in the bot, also after the sheet was closed, for as long as the link works.
 * `checkTelegramLink` then reads the page again, and that takes away what was tapped.
 */
export function useTelegramLink(role: string): { start: () => void; sheet: ReactNode } {
  const t = useTranslations('settings.telegram')
  const tUi = useTranslations('ui')
  const toast = useToast()
  const online = useOnline()
  const [starting, act] = useAct()
  const { value: shown, show, close, sheet } = useSheet<true>()
  const [link, setLink] = useState<{ url: string; qrSvg: string; until: number } | null>(null)
  const [expired, setExpired] = useState(false)
  /** The sheet may be closed again before the link has come */
  const wanted = useRef(false)

  const start = () => {
    wanted.current = true
    if (link || starting) {
      show(true)
      // A new link would make this one worthless, and there are only five of them in ten minutes.
      if (link) openOnPhone(link.url)
      return
    }
    if (online) show(true) // without a connection there is only a toast
    void act(startTelegramLink, {
      onOk: ({ url, qrSvg }) => {
        setLink({ url, qrSvg, until: Date.now() + LASTS_MS })
        setExpired(false)
        if (wanted.current) openOnPhone(url)
      },
    })
  }
  const dismiss = () => {
    wanted.current = false
    close()
  }

  usePolling(
    async () => {
      if (!link) return
      const answer = await checkTelegramLink().catch(() => null)
      if (answer?.ok && answer.data) {
        setLink(null)
        dismiss()
        toast.show({ message: t('connected') })
      } else if (Date.now() >= link.until) {
        setLink(null)
        setExpired(true)
      }
    },
    link ? EVERY_MS : null,
  )

  const waiting = link !== null || starting
  return {
    start,
    sheet: shown && (
      <Sheet
        {...sheet}
        onClose={dismiss}
        art="phone"
        title={t('connect')}
        description={
          (waiting || expired) && <span aria-live="polite">{t(waiting ? 'waiting' : 'expired', { role })}</span>
        }
        footer={
          <>
            {link ? (
              <OpenTelegram url={link.url} />
            ) : (
              <Button block loading={starting} onClick={start} data-testid="tg-start-again">
                {t(starting ? 'openTelegram' : 'connect')}
              </Button>
            )}
            <Button variant="ghost" block onClick={dismiss}>
              {tUi('close')}
            </Button>
          </>
        }
        data-testid="tg-link-sheet"
      >
        {/* For a phone beside this screen. On the phone itself nobody can scan it. */}
        {waiting && (
          <div className="hidden flex-col items-center gap-3 md:flex">
            <QRCard
              state={link ? 'active' : 'loading'}
              size={240}
              svg={link?.qrSvg}
              alt={t('qrAlt')}
              className="p-0"
              data-testid="tg-link-qr"
            />
            <p className="text-center text-small text-muted">{t('scanHint', { role })}</p>
          </div>
        )}
      </Sheet>
    ),
  }
}
