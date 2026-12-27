'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, type FocusEvent } from 'react'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { FormSheet } from '@/components/ui/form-sheet'
import { IconButton } from '@/components/ui/icon-button'
import { ListRow } from '@/components/ui/list-row'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { TextArea } from '@/components/ui/text-area'
import { reinstateCertificate, revokeCertificate } from '@/features/certificates/actions'
import { REASON } from '@/features/certificates/staff-schemas'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import { fits, tidyText } from '@/features/works/text'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { ReissueSheet } from './reissue-sheet'

export type DecisionProps = SheetState & {
  certificate: StaffCertificate
  onDone: () => void
}

type CertificateMenuProps = {
  certificate: StaffCertificate
  /** Whose row it is, or which of a person's certificates */
  name: string
  /** What else can be done with the row: «Изменить часы» */
  more?: MenuItem[]
  /** After a decision, where the page does not follow the server by itself: the sheet of a student */
  onChanged?: () => void
  className?: string
}

/** The popover opens inside its list: where the edge of a table or a sheet cuts it off, that scrolls */
const showWhole = ({ target }: FocusEvent<HTMLElement>) => {
  // -1: an item of the popover. On a phone the items have a sheet to themselves
  if (target.tabIndex < 0) target.closest('[role="menu"]')?.scrollIntoView?.({ block: 'nearest' })
}

/**
 * «···» of a certificate for the staff of its school (P7-S6). The server has said what this person may do with it (`can`), and
 * the database checks it once more.
 */
export function CertificateMenu({ certificate, name, more = [], onChanged, className }: CertificateMenuProps) {
  const t = useTranslations('certificates.staff')
  const tUi = useTranslations('ui')
  const router = useRouter()
  // As it was when the sheet opened: what a colleague changes meanwhile must not change the words under the finger
  const { value, show, close, sheet } = useSheet<{ step: keyof StaffCertificate['can']; about: StaffCertificate }>()
  const { code, can } = certificate

  const STEPS = [
    { key: 'reissue', label: t('reissue'), testId: 'certificate-reissue' },
    { key: 'revoke', label: t('revoke'), testId: 'certificate-revoke' },
    { key: 'reinstate', label: t('reinstate'), testId: 'certificate-reinstate' },
  ] as const
  const items: MenuItem[] = [
    {
      key: 'verify',
      label: t('openVerify'),
      onSelect: () => router.push(`/verify/${code}`),
      testId: 'certificate-verify',
    },
    ...more,
    ...STEPS.filter(({ key }) => can[key]).map((step) => ({
      ...step,
      onSelect: () => show({ step: step.key, about: certificate }),
    })),
  ]
  const decision = value && {
    ...sheet,
    certificate: value.about,
    onDone: () => {
      close()
      onChanged?.()
    },
  }
  const label = tUi('actionsFor', { name })
  return (
    <>
      <Menu
        label={label}
        items={items}
        className={className}
        onFocus={showWhole}
        trigger={(props) => <IconButton {...props} glyph="more" label={label} data-testid="certificate-menu" />}
      />
      {decision && value.step === 'revoke' && <RevokeSheet {...decision} />}
      {decision && value.step === 'reinstate' && <ReinstateSheet {...decision} />}
      {decision && value.step === 'reissue' && <ReissueSheet {...decision} />}
    </>
  )
}

/** Which one: in a list of many the question alone would not say it. Spans, because it also stands in a paragraph. */
function Which({ certificate: { title, student, code } }: Pick<DecisionProps, 'certificate'>) {
  return (
    <span className="block">
      <span className="block text-body-strong wrap-anywhere text-ink">{title}</span>
      <span className="block text-small wrap-anywhere text-muted">{`${student} · ${code}`}</span>
    </span>
  )
}

/** «Отозвать грамоту»: the reason stays with the certificate, the student hears that it is no longer valid. */
function RevokeSheet({ certificate, onDone, ...sheet }: DecisionProps) {
  const t = useTranslations('certificates.staff')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()
  const save = () => {
    if (!fits(tidyText(reason), REASON.min, REASON.max)) return setError(t('reasonHint'))
    return act(() => revokeCertificate({ code: certificate.code, reason }), {
      done: t('revokedToast'),
      onOk: onDone,
      onError: ({ field }) => {
        if (field !== 'reason') return false
        setError(t('reasonHint'))
        return true
      },
    })
  }
  return (
    <FormSheet
      {...sheet}
      art="lock"
      title={t('revokeTitle')}
      description={t('revokeBody')}
      submitLabel={t('revoke')}
      submitTestId="certificate-revoke-confirm"
      pending={pending}
      onSubmit={save}
      data-testid="certificate-revoke-sheet"
    >
      <Which certificate={certificate} />
      <TextArea
        label={t('reason')}
        hint={t('reasonHint')}
        error={error}
        counter={REASON.max}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value)
          setError(undefined)
        }}
        data-testid="certificate-reason"
      />
    </FormSheet>
  )
}

function ReinstateSheet({ certificate, onDone, ...sheet }: DecisionProps) {
  const t = useTranslations('certificates.staff')
  const [, act] = useAct()
  return (
    <ConfirmSheet
      {...sheet}
      art="medal-check"
      title={t('reinstateTitle')}
      body={
        <>
          {t('reinstateBody')}
          <span className="mt-3.5 block">
            <Which certificate={certificate} />
          </span>
        </>
      }
      confirmLabel={t('reinstate')}
      confirmTestId="certificate-reinstate-confirm"
      onConfirm={() =>
        act(() => reinstateCertificate({ code: certificate.code }), { done: t('reinstatedToast'), onOk: onDone })
      }
      data-testid="certificate-reinstate-sheet"
    />
  )
}

type StaffCertificateRowProps = Pick<CertificateMenuProps, 'certificate' | 'onChanged'> & {
  /** The list is of one person: the kind of the certificate says more than the name again */
  ofOne?: boolean
}

/** A certificate in a list for the staff: «Выданные вами награды», «Грамоты» of a student */
export function StaffCertificateRow({ certificate, ofOne = false, onChanged }: StaffCertificateRowProps) {
  const t = useTranslations('certificates')
  const { code, kind, title, student, issuedOn, revoked, replaced } = certificate
  return (
    <ListRow
      as="li"
      data-id={code}
      data-testid="staff-certificate"
      data-status={revoked ? 'revoked' : 'issued'}
      label={title}
      sublabel={
        <span className="flex flex-col items-start gap-1">
          <span>{`${ofOne ? t(`kind.${kind}`) : student} · ${issuedOn}`}</span>
          <span className="tabular-nums">{code}</span>
          {/* The student holds a corrected one: nothing was taken away, so this is no red */}
          {replaced ? (
            <Tag tone="quiet" label={t('staff.replaced')} />
          ) : (
            revoked && <StatusPill kind="certificate_status" status="revoked" label={t('status.revoked')} />
          )}
        </span>
      }
      trailing="button"
      trailingContent={
        <CertificateMenu certificate={certificate} name={title} onChanged={onChanged} className="-mr-2.5" />
      }
    />
  )
}
