'use client'
import { useTranslations } from 'next-intl'
import { Button, type ButtonProps } from '@/components/ui/button'
import { useTelegramLink } from './use-telegram-link'

type TelegramLinkButtonProps = Pick<ButtonProps, 'variant' | 'tone'> & {
  role: string
  /** Where the button promises more than the link: «Получить купон в Telegram» */
  label?: string
  'data-testid'?: string
}

/** «Связать Telegram» on a page that is about something else. For people without a link, on a deployment with a bot. */
export function TelegramLinkButton({
  role,
  label,
  'data-testid': testId = 'tg-link-button',
  ...look
}: TelegramLinkButtonProps) {
  const t = useTranslations('settings.telegram')
  const { start, sheet } = useTelegramLink(role)
  return (
    <>
      <Button {...look} block onClick={start} data-testid={testId}>
        {label ?? t('connect')}
      </Button>
      {sheet}
    </>
  )
}
