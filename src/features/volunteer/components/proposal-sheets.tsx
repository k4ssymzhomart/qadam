'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { FormSheet } from '@/components/ui/form-sheet'
import { Stepper } from '@/components/ui/stepper'
import { TextArea } from '@/components/ui/text-area'
import { useToast } from '@/components/ui/toast'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { decideProposal } from '../actions'
import { joinReasons, RETURN_REASONS, type ReturnReason } from '../return-reasons'

import { RequiredCheck, ToggleRow } from './form-fields'

/** The part of `PendingProposal` that is decided here */
type Proposal = { id: string; durationHours: number; needsAdult: boolean; adultOnSite: boolean }
type SheetProps = {
  proposal: Proposal
  sheet: SheetState
  pending: boolean
  act: ReturnType<typeof useAct>[1]
}

/** Another teacher was quicker: the sheet has nothing left to decide, and the list behind it is fresh already. */
const DECIDED = 'teacher.initiatives.decided'
const MAX = 300

/** «Одобрить» and «Вернуть с комментарием» of one proposal (P3-S9). */
export function ProposalActions({ proposal, describedBy }: { proposal: Proposal; describedBy?: string }) {
  const t = useTranslations('teacher.initiatives')
  const approve = useSheet<true>()
  const back = useSheet<true>()
  // Here and not in the sheets: the buttons leave with the decision, and `useAct` then looks after the focus
  const [pending, act] = useAct()
  return (
    <>
      <Button
        variant="soft"
        size="sm"
        aria-describedby={describedBy}
        onClick={() => approve.show(true)}
        data-testid="proposal-approve"
      >
        {t('approve')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-describedby={describedBy}
        onClick={() => back.show(true)}
        data-testid="proposal-return"
      >
        {t('returnWithComment')}
      </Button>
      {approve.value && <ApproveSheet proposal={proposal} sheet={approve.sheet} pending={pending} act={act} />}
      {back.value && <ReturnSheet proposal={proposal} sheet={back.sheet} pending={pending} act={act} />}
    </>
  )
}

function ApproveSheet({ proposal, sheet, pending, act }: SheetProps) {
  const t = useTranslations('teacher.initiatives')
  const toast = useToast()
  const [hours, setHours] = useState(proposal.durationHours)
  const [adult, setAdult] = useState(proposal.adultOnSite)
  const [grant, setGrant] = useState(false)
  const [error, setError] = useState<string>()
  return (
    <FormSheet
      {...sheet}
      art="megaphone"
      title={t('approveTitle')}
      description={t('approveBody')}
      submitLabel={t('approve')}
      submitTestId="approve-confirm"
      pending={pending}
      onSubmit={() =>
        act(
          () =>
            decideProposal({
              initiativeId: proposal.id,
              decision: 'approve',
              hours,
              ...(proposal.needsAdult && { adultOnSite: adult }),
              grantOrganizer: grant,
            }),
          {
            onOk: ({ grantFailed }) => {
              sheet.onClose()
              toast.show({ message: t('approved') })
              if (grantFailed) toast.show({ message: t('grantFailed'), tone: 'error' })
            },
            onError: ({ key, field }, text) => {
              if (key === DECIDED) sheet.onClose()
              if (field !== 'adultOnSite') return false
              setError(text)
              return true
            },
          },
        )
      }
      data-testid="approve-sheet"
    >
      <Stepper
        label={t('form.hours')}
        min={0.5}
        max={12}
        step={0.5}
        value={hours}
        onChange={setHours}
        data-testid="approve-hours"
      />
      {proposal.needsAdult && (
        <RequiredCheck
          label={t('adultOnSite')}
          error={error}
          checked={adult}
          onChange={(e) => {
            setAdult(e.target.checked)
            setError(undefined)
          }}
          data-testid="approve-adult"
        />
      )}
      <ToggleRow label={t('grantToggle')} checked={grant} onChange={setGrant} testId="approve-grant-toggle" />
    </FormSheet>
  )
}

function ReturnSheet({ proposal, sheet, pending, act }: SheetProps) {
  const t = useTranslations('teacher.initiatives')
  const tSchool = useTranslations('teacher.school')
  const [chosen, setChosen] = useState<readonly ReturnReason[]>([])
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string>()
  const reasons = chosen.map((reason) => t(`reasons.${reason}`))
  // The student gets one text of at most 300 characters: the chips and the full stop after them take their part of it
  const left = MAX - (chosen.length > 0 ? joinReasons(reasons).length + 2 : 0)
  return (
    <FormSheet
      {...sheet}
      art="envelope"
      title={t('returnTitle')}
      description={t('returnBody')}
      submitLabel={t('returnWithComment')}
      submitTestId="return-confirm"
      pending={pending}
      onSubmit={() =>
        act(
          () =>
            decideProposal({
              initiativeId: proposal.id,
              decision: 'return',
              reason: joinReasons([...reasons, comment]),
            }),
          {
            done: t('returnedToast'),
            onOk: sheet.onClose,
            onError: ({ key, field }) => {
              if (key === DECIDED) sheet.onClose()
              if (field !== 'reason') return false
              setError(tSchool('reasonHint'))
              return true
            },
          },
        )
      }
      data-testid="return-sheet"
    >
      <ChipGroup selection="multi" legend={t('reason')}>
        {RETURN_REASONS.map((reason) => (
          <Chip
            key={reason}
            label={t(`reasons.${reason}`)}
            selected={chosen.includes(reason)}
            onClick={() => {
              setChosen(chosen.includes(reason) ? chosen.filter((r) => r !== reason) : [...chosen, reason])
              setError(undefined)
            }}
            data-testid={`return-reason-${reason}`}
          />
        ))}
      </ChipGroup>
      <TextArea
        label={t('ownComment')}
        hint={chosen.length === 0 ? tSchool('reasonHint') : undefined}
        error={error}
        counter={left}
        value={comment}
        onChange={(e) => {
          setComment(e.target.value)
          setError(undefined)
        }}
        data-testid="return-comment"
      />
    </FormSheet>
  )
}
