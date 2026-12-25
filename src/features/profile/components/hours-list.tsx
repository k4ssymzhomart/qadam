'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { Art } from '@/components/ui/art'
import { FormSheet } from '@/components/ui/form-sheet'
import { IconButton } from '@/components/ui/icon-button'
import { ListRow } from '@/components/ui/list-row'
import { Menu } from '@/components/ui/menu'
import { StatusPill } from '@/components/ui/status-pill'
import { TextArea } from '@/components/ui/text-area'
import { disputeHours } from '@/features/volunteer/actions'
import { restoreFocus, whatWasPressed, type Pressed } from '@/lib/restore-focus'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import type { HoursRow } from '../hours'

/** One row per action I was at (US-VOL-14); a confirmed one can be reported once (US-VOL-18). */
export function HoursList({ rows }: { rows: HoursRow[] }) {
  const t = useTranslations('home.hours')
  const tVolunteer = useTranslations('volunteer')
  const tUi = useTranslations('ui')
  const router = useRouter()
  const dispute = useSheet<string>()
  const [pending, act] = useAct()
  const menus = rows.some((row) => row.canReport)

  // A reported row has no menu any more: the keyboard goes on from the heading, whichever comes last, rows or closing.
  const pressed = useRef<Pressed | null>(null)
  useEffect(() => restoreFocus(pressed.current), [rows])

  const send = (message: string) =>
    act(() => disputeHours({ signupId: dispute.value, message }), {
      done: t('sent'),
      onOk: dispute.close,
      onError: ({ key }) => {
        if (key !== 'errors.already_reported') return
        // Sent from another tab or phone: the row should say so too.
        dispute.close()
        router.refresh()
      },
    })

  return (
    <>
      <ul data-testid="me-hours-list">
        {rows.map(({ signupId, title: known, dateLabel, hoursLabel, confirmed, curator, canReport, reported }) => {
          const title = known ?? t('untitled')
          return (
            <ListRow
              key={signupId}
              as="li"
              data-testid="hours-row"
              data-id={signupId}
              leading={<Art name="stopwatch" size={28} />}
              label={title}
              sublabel={
                <>
                  {curator ? `${dateLabel} · ${curator}` : dateLabel}
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <StatusPill
                      kind="signup_status"
                      status="attended"
                      confirmed={confirmed}
                      label={confirmed ? tVolunteer('confirmed') : tVolunteer('status.attended')}
                    />
                    {reported && t('sent')}
                  </span>
                </>
              }
              value={hoursLabel !== null && tVolunteer('hours', { n: hoursLabel })}
              trailing="button"
              trailingContent={
                canReport ? (
                  <Menu
                    label={tUi('actionsFor', { name: title })}
                    items={[
                      {
                        key: 'report',
                        label: t('reportError'),
                        onSelect: () => {
                          pressed.current = whatWasPressed()
                          dispute.show(signupId)
                        },
                        testId: 'hours-report-error',
                      },
                    ]}
                    className="-my-2 -mr-2.5 -ml-3.5"
                    trigger={(props) => (
                      <IconButton
                        {...props}
                        glyph="more"
                        label={tUi('actionsFor', { name: title })}
                        data-testid="hours-row-menu"
                      />
                    )}
                  />
                ) : (
                  // as wide as the button, so the hours stand under each other
                  menus && <span aria-hidden="true" className="w-5" />
                )
              }
            />
          )
        })}
      </ul>
      {dispute.value && (
        <DisputeSheet
          {...dispute.sheet}
          onAfterClose={() => {
            dispute.sheet.onAfterClose()
            requestAnimationFrame(() => restoreFocus(pressed.current))
          }}
          pending={pending}
          onSend={send}
        />
      )}
    </>
  )
}

const MIN = 3
const MAX = 300

/** «Что не так с часами?»: the message goes to the curator. What was typed stays when the sending fails. */
function DisputeSheet({
  pending,
  onSend,
  ...sheet
}: SheetState & { pending: boolean; onSend: (message: string) => Promise<void> }) {
  const t = useTranslations('home.hours')
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)
  const message = text.trim()
  return (
    <FormSheet
      {...sheet}
      art="stopwatch"
      title={t('disputeTitle')}
      description={t('disputeBody')}
      submitLabel={t('send')}
      submitTestId="dispute-send"
      pending={pending}
      onSubmit={() => {
        const bad = message.length < MIN || message.length > MAX
        setWrong(bad)
        if (!bad) return onSend(message)
      }}
      data-testid="dispute-sheet"
    >
      <TextArea
        label={t('disputeLabel')}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setWrong(false)
        }}
        hint={t('disputeHint')}
        error={wrong ? t('disputeHint') : undefined}
        counter={MAX}
        data-testid="dispute-message"
      />
    </FormSheet>
  )
}
