'use client'
import { useTranslations } from 'next-intl'
import { useOptimistic } from 'react'
import { Toggle } from '@/components/ui/toggle'
import { useAct } from '@/lib/use-act'
import { setSchoolPartner, updatePartner } from '../partner-actions'

type PartnerSwitchProps = {
  partnerId: string
  /** «На грамотах · {school}»; without it the switch is «Активен» */
  schoolId?: string
  on: boolean
  disabled?: boolean
  /** Only where no row beside it names the switch: in the table */
  label?: string
}

/** It answers under the finger and goes back when the server refuses. A second tap waits for the first. */
export function PartnerSwitch({ partnerId, schoolId, on, disabled, label }: PartnerSwitchProps) {
  const t = useTranslations('ui')
  const [pending, act] = useAct()
  const [shown, show] = useOptimistic(on)

  const flip = (next: boolean) => {
    if (pending) return
    void act(
      () => {
        show(next)
        return schoolId
          ? setSchoolPartner({ partnerId, schoolId, on: next })
          : updatePartner({ partnerId, isActive: next })
      },
      { done: t('saved') },
    )
  }
  return (
    <Toggle
      checked={shown}
      onCheckedChange={flip}
      disabled={disabled}
      aria-busy={pending || undefined}
      label={label}
      data-testid={schoolId ? 'partner-on-certs' : 'partner-active'}
      data-school={schoolId}
    />
  )
}
