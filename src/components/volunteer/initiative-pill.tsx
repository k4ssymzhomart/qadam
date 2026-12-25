import { useTranslations } from 'next-intl'
import { StatusPill } from '@/components/ui/status-pill'
import type { InitiativeStatus } from '@/features/volunteer/types'

type InitiativePillProps = {
  status: InitiativeStatus
  /** The action has ended, whether or not its list is confirmed */
  ended: boolean
  /** It has begun, or its deadline has passed: nobody signs up any more */
  signupClosed: boolean
}

/** The status as the staff reads it. What can still be done with an action follows from the status itself. */
export function InitiativePill({ status, ended, signupClosed }: InitiativePillProps) {
  const t = useTranslations('volunteer')
  const shown = status === 'published' && ended ? 'completed' : status
  return (
    <StatusPill
      kind="initiative_status"
      status={shown}
      label={shown === 'published' && signupClosed ? t('closed') : t(`initiativeStatus.${shown}`)}
    />
  )
}
