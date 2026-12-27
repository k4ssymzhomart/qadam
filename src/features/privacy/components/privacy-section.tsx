'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { FormSheet } from '@/components/ui/form-sheet'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { OptionRow } from '@/components/ui/option-row'
import { SettingsSection } from '@/components/ui/settings-section'
import { TextField } from '@/components/ui/text-field'
import { useToast } from '@/components/ui/toast'
import { Toggle } from '@/components/ui/toggle'
import type { Signature } from '@/features/onboarding/components/steps'
import { hasCommittee, meSheetHref, type MeSheet } from '@/features/profile/me-sheets'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { requestGuardianConsent, savePseudonym, saveSignature, setCommitteeVisibility } from '../actions'

type PrivacySectionProps = {
  displayName: string
  signature: Signature
  pseudonym: string
  grade: number | null
  committeeVisible: boolean
  /** The day the school recorded a parent's consent */
  consentDate: string | null
}

/** The entry of the history on the screen; undefined in a Safari that does not know it yet */
const entryNow = () =>
  (window as { navigation?: { currentEntry: { key: string } | null } }).navigation?.currentEntry?.key

/** The row that has led to a sheet on /me, and from which entry. Closing the sheet comes back to that very entry. */
let left: { sheet: MeSheet; entry?: string } | null = null

/** «Приватность» of a student (docs/02 §7.31) [N5, N9]. The database decides about the committee switch. */
export function PrivacySection(props: PrivacySectionProps) {
  const t = useTranslations('settings')
  const tPrivacy = useTranslations('privacy')
  const tSignature = useTranslations('privacy.signature')
  const { value: editing, show, sheet } = useSheet<'signature' | 'pseudonym'>()

  // A closed sheet gives the focus back to what has opened it (docs/02 §9); here that is on another page
  useEffect(() => {
    const back = left?.entry !== undefined && left.entry === entryNow() ? meSheetHref(left.sheet) : null
    left = null
    if (back) document.querySelector<HTMLElement>(`#privacy a[href="${back}"]`)?.focus({ preventScroll: true })
  }, [])
  const senior = hasCommittee(props.grade)
  const label = { name: props.displayName, pseudonym: tSignature('pseudonym'), anonymous: tSignature('anonymous') }
  return (
    <SettingsSection
      card
      title={t('privacy')}
      id="privacy"
      footnote={senior ? tPrivacy('committeeScope') : tSignature('juniorNote')}
      data-testid="settings-privacy"
    >
      <ListRow
        leading={<Art name="wand" size={28} />}
        label={tSignature('title')}
        value={label[props.signature]}
        onClick={() => show('signature')}
        data-testid="settings-signature"
      />
      <ListRow
        leading={<Art name="nametag" size={28} />}
        label={tSignature('pseudonym')}
        value={props.pseudonym}
        onClick={() => show('pseudonym')}
        data-testid="settings-pseudonym"
      />
      {senior && (
        <>
          <CommitteeSwitch initial={props.committeeVisible} />
          <ListRow
            leading={<Art name="document" size={28} />}
            label={tPrivacy('preview')}
            href={meSheetHref('committee-preview')}
            prefetch={false} // opening it counts as a look at it
            onClickCapture={() => (left = { sheet: 'committee-preview', entry: entryNow() })}
            data-testid="settings-committee-preview"
          />
          <ListRow
            leading={<Art name="shield" size={28} />}
            label={tPrivacy('viewers')}
            href={meSheetHref('profile-views')}
            prefetch={false}
            onClickCapture={() => (left = { sheet: 'profile-views', entry: entryNow() })}
            data-testid="settings-profile-views"
          />
        </>
      )}
      <ListRow
        leading={<Art name="scales" size={28} />}
        label={tPrivacy('guardianConsent')}
        value={tPrivacy(props.consentDate ? 'consentRecorded' : 'consentMissing')}
        sublabel={props.consentDate ?? undefined}
        data-testid="settings-consent"
      />
      {editing === 'signature' && <SignatureSheet {...props} sheet={sheet} />}
      {editing === 'pseudonym' && <PseudonymSheet saved={props.pseudonym} sheet={sheet} />}
    </SettingsSection>
  )
}

function CommitteeSwitch({ initial }: { initial: boolean }) {
  const t = useTranslations('privacy')
  const tUi = useTranslations('ui')
  const [visible, setVisible] = useState(initial)
  const [refused, setRefused] = useState<'consent' | 'membership' | null>(null)
  const [pending, act] = useAct()
  const [asking, ask] = useAct()
  const toast = useToast()
  const router = useRouter()

  const flip = (next: boolean) => {
    if (pending) return
    setRefused(null)
    void act(() => setCommitteeVisibility({ visible: next }), {
      done: tUi('saved'),
      onOk: () => {
        setVisible(next)
        router.refresh() // the note under «Имя» says who sees the surname; onboarding shares this action
      },
      onError: ({ key }) => {
        if (key === 'errors.guardian_consent_required') setRefused('consent')
        else if (key === 'errors.only_verified_students') setRefused('membership')
        else return false
        return true
      },
    })
  }
  return (
    <>
      <ListRow
        leading={<Art name="search-speech" size={28} />}
        label={t('committeeToggle')}
        sublabel={t('committeeName')}
        trailing="toggle"
        trailingContent={
          // Not `disabled` while it saves: that would drop the keyboard focus
          <Toggle
            checked={visible}
            aria-disabled={pending || undefined}
            aria-busy={pending || undefined}
            onCheckedChange={flip}
            className="aria-disabled:opacity-40"
            data-testid="settings-committee-toggle"
          />
        }
      />
      {refused === 'consent' && (
        <Notice
          tone="info"
          className="my-3"
          data-testid="settings-consent-needed"
          action={
            <Button
              variant="white"
              tone="onLilac"
              size="sm"
              loading={asking}
              onClick={() =>
                ask(requestGuardianConsent, {
                  done: t('consentRequested'),
                  onError: ({ key }) => {
                    if (key !== 'errors.rate_limited') return false
                    toast.show({ message: t('consentAlreadyRequested') })
                    return true
                  },
                })
              }
              data-testid="settings-ask-consent"
            >
              {t('askConsent')}
            </Button>
          }
        >
          {t('needConsent')}
        </Notice>
      )}
      {refused === 'membership' && (
        <Notice tone="info" className="my-3">
          {t('visibility.verifyFirst')}
        </Notice>
      )}
    </>
  )
}

function SignatureSheet({ sheet, ...me }: PrivacySectionProps & { sheet: SheetState }) {
  const t = useTranslations('settings')
  const tSignature = useTranslations('privacy.signature')
  const tUi = useTranslations('ui')
  const router = useRouter()
  const [display, setDisplay] = useState(me.signature)
  const [pending, act] = useAct()
  const option = (value: Signature, label: string, description?: string) => (
    <OptionRow
      type="radio"
      name="signature"
      inputValue={value}
      label={label}
      description={description}
      checked={display === value}
      onChange={() => setDisplay(value)}
      data-testid={`onb-signature-${value}`}
    />
  )
  return (
    <FormSheet
      {...sheet}
      art="wand"
      title={tSignature('title')}
      submitLabel={t('save')}
      submitTestId="settings-signature-save"
      pending={pending}
      onSubmit={() =>
        act(() => saveSignature({ display }), {
          done: tUi('saved'),
          onOk: () => {
            sheet.onClose()
            router.refresh() // onboarding shares this action, so it does not refresh the page itself
          },
        })
      }
    >
      <fieldset className="flex flex-col gap-3 wrap-anywhere">
        <legend className="sr-only">{tSignature('title')}</legend>
        {option('pseudonym', tSignature('pseudonym'), me.pseudonym)}
        {option('name', me.displayName)}
        {option('anonymous', tSignature('anonymous'))}
      </fieldset>
      <div className="flex flex-col gap-2 text-small text-muted">
        <p>{tSignature('perWork')}</p>
        {me.grade !== null && me.grade < 9 && <p>{tSignature('juniorNote')}</p>}
      </div>
    </FormSheet>
  )
}

/** A setting of its own: saving it leaves the signature alone, so the sheet does not offer one. */
function PseudonymSheet({ saved, sheet }: { saved: string; sheet: SheetState }) {
  const t = useTranslations('settings')
  const tSignature = useTranslations('privacy.signature')
  const tUi = useTranslations('ui')
  const [pseudonym, setPseudonym] = useState(saved)
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()
  return (
    <FormSheet
      {...sheet}
      art="nametag"
      title={tSignature('pseudonym')}
      submitLabel={t('save')}
      submitTestId="settings-signature-save"
      pending={pending}
      onSubmit={() =>
        act(() => savePseudonym({ pseudonym }), {
          done: tUi('saved'),
          onOk: sheet.onClose,
          onError: (e, text) => {
            if (e.field !== 'pseudonym') return false
            setError(text)
            return true
          },
        })
      }
    >
      <TextField
        label={tSignature('pseudonym')}
        name="pseudonym"
        autoComplete="off"
        maxLength={20}
        value={pseudonym}
        hint={tSignature('pseudonymHint')}
        error={error}
        onChange={(e) => {
          setPseudonym(e.target.value)
          setError(undefined)
        }}
        data-testid="onb-pseudonym"
      />
    </FormSheet>
  )
}
