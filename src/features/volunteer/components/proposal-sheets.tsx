'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { ActionBar } from '@/components/shell/action-bar'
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
import type { ProposalTerms } from '../types'
import { RequiredCheck, ToggleRow } from './form-fields'

type SheetProps = {
  proposal: ProposalTerms
  sheet: SheetState
  pending: boolean
  act: ReturnType<typeof useAct>[1]
}

/** Nothing left to decide in this sheet: somebody was quicker, or the action behind it is another one by now. */
const OVER: readonly string[] = [
  'teacher.initiatives.decided',
  'teacher.initiatives.changed',
  'teacher.initiatives.startPassed',
]
const MAX = 300

type ProposalActionsProps = {
  proposal: ProposalTerms
  describedBy?: string
  /** On the page of the proposal «Одобрить» is the ink button of the bar; in a row of the list both are small */
  page?: boolean
}

/** «Одобрить» and «Вернуть с комментарием» of one proposal (P3-S9). */
export function ProposalActions({ proposal, describedBy, page = false }: ProposalActionsProps) {
  const t = useTranslations('teacher.initiatives')
  // What was on the screen when the sheet opened: a refresh behind it must not slip in another version
  const approve = useSheet<ProposalTerms>()
  const back = useSheet<ProposalTerms>()
  // Here and not in the sheets: the buttons leave with the decision, and `useAct` then looks after the focus
  const [pending, act] = useAct()
  const look = { size: page ? 'lg' : 'sm', block: page, 'aria-describedby': describedBy } as const
  const first = { ...look, variant: page ? 'ink' : 'soft' } as const
  const yes = proposal.passed ? (
    <Button {...first} href={`/teacher/initiatives/${proposal.id}?mode=edit`} data-testid="proposal-edit">
      {t('edit')}
    </Button>
  ) : (
    <Button {...first} onClick={() => approve.show(proposal)} data-testid="proposal-approve">
      {t('approve')}
    </Button>
  )
  const no = (
    <Button {...look} variant="ghost" onClick={() => back.show(proposal)} data-testid="proposal-return">
      {t('returnWithComment')}
    </Button>
  )
  return (
    <>
      {page ? (
        // On a phone the bar reaches down behind the tab bar
        <ActionBar
          primary={yes}
          secondary={no}
          className="-mx-page -mb-(--tabbar-h) pb-[calc(1rem+var(--tabbar-h))] max-[359px]:-mx-page-sm md:mx-0 md:mb-0"
        />
      ) : (
        <>
          {yes}
          {no}
        </>
      )}
      {approve.value && <ApproveSheet proposal={approve.value} sheet={approve.sheet} pending={pending} act={act} />}
      {back.value && <ReturnSheet proposal={back.value} sheet={back.sheet} pending={pending} act={act} />}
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
  const version = useRef(proposal.version)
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
          async () => {
            const result = await decideProposal({
              initiativeId: proposal.id,
              decision: 'approve',
              version: version.current,
              hours,
              ...(proposal.needsAdult && { adultOnSite: adult }),
              grantOrganizer: grant,
            })
            if ('version' in result && result.version) version.current = result.version
            return result
          },
          {
            onOk: ({ grantFailed }) => {
              sheet.onClose()
              toast.show({ message: t('approved') })
              if (grantFailed) toast.show({ message: t('grantFailed'), tone: 'error' })
            },
            onError: ({ key, field }, text) => {
              if (OVER.includes(key)) sheet.onClose()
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
              if (OVER.includes(key)) sheet.onClose()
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
