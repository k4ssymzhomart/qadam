'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { useAct } from '@/lib/use-act'
import { sendCouponToTelegram } from '../actions'

const REST_MS = 30_000

/** The bot brings the coupon once more. The button rests for half a minute then: the message may take a moment to arrive. */
export function SendCouponButton({ slug, label }: { slug: string; label: string }) {
  const t = useTranslations('settings.telegram')
  const toast = useToast()
  const router = useRouter()
  const [pending, act] = useAct()
  const [resting, setResting] = useState(false)
  useEffect(() => {
    if (!resting) return
    const timer = setTimeout(() => setResting(false), REST_MS)
    return () => clearTimeout(timer)
  }, [resting])

  const send = () =>
    act(() => sendCouponToTelegram({ slug }), {
      onOk: ({ state }) => {
        setResting(true)
        toast.show({ message: t('sentToTelegram') })
        // The bot has said that it is used or void: this page shows it as well.
        if (state !== 'active') router.refresh()
      },
      // Unlinked in the bot or on another device: after this the button starts the linking.
      onError: ({ key }) => {
        if (key === 'errors.telegram_not_linked') router.refresh()
      },
    })
  return (
    <Button
      variant="soft"
      block
      loading={pending}
      // Not `disabled`: that would drop the keyboard focus
      aria-disabled={resting || undefined}
      onClick={() => !resting && void send()}
      data-testid="tg-link-button"
    >
      {label}
    </Button>
  )
}
