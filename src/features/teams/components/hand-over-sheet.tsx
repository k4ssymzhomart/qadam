'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormSheet } from '@/components/ui/form-sheet'
import { Sheet } from '@/components/ui/sheet'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { transferLead } from '../actions'
import { ChoiceGroup } from './choice-group'

type HandOverSheetProps = SheetState & {
  teamId: string
  /** Who can take over: everybody else whose account the school confirms */
  members: readonly { id: string; label: string; description: string }[]
  /** Chosen in the menu of a member */
  to: string | null
}

/** «Кому передать лидерство?» (P4-S12). The former owner stays as a member and can then leave. */
export function HandOverSheet({ teamId, members, to, ...sheet }: HandOverSheetProps) {
  const t = useTranslations('teams')
  const tUi = useTranslations('ui')
  const [pending, act] = useAct()
  const [chosen, setChosen] = useState(to ?? (members.length === 1 ? members[0]!.id : null))
  const [missing, setMissing] = useState(false)
  const next = members.find((member) => member.id === chosen) // may have left meanwhile

  if (members.length === 0)
    return (
      <Sheet
        {...sheet}
        art="crown"
        title={t('handOverTitle')}
        description={t('handOverEmpty')}
        footer={
          <Button variant="soft" block onClick={sheet.onClose}>
            {tUi('close')}
          </Button>
        }
        data-testid="hand-over-sheet"
      />
    )

  const submit = () => {
    setMissing(!next)
    if (!next) return
    return act(() => transferLead({ teamId, newOwnerId: next.id }), {
      done: t('handedOver', { name: next.label }),
      onOk: sheet.onClose,
    })
  }
  return (
    <FormSheet
      {...sheet}
      art="crown"
      title={t('handOverTitle')}
      description={t('handOverBody')}
      submitLabel={t('handOver')}
      submitTestId="hand-over-submit"
      pending={pending}
      onSubmit={submit}
      data-testid="hand-over-sheet"
    >
      <ChoiceGroup
        name="new-lead"
        legend={t('members')}
        options={members}
        value={next?.id ?? null}
        onChange={(id) => {
          setChosen(id)
          setMissing(false)
        }}
        error={missing ? t('errMember') : undefined}
        testId="hand-over-member"
      />
    </FormSheet>
  )
}
