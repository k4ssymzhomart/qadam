'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { FormSheet } from '@/components/ui/form-sheet'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { SettingsSection } from '@/components/ui/settings-section'
import { useToast } from '@/components/ui/toast'
import { Toggle } from '@/components/ui/toggle'
import { SignaturePicker, type Signature } from '@/features/onboarding/components/steps'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { requestGuardianConsent, saveSignature, setCommitteeVisibility } from '../actions'

type PrivacySectionProps = {
  displayName: string
  signature: Signature
  pseudonym: string
  grade: number | null
  committeeVisible: boolean
  /** The day the school recorded a parent's consent */
  consentDate: string | null
}

/** «Приватность» of a student (docs/02 §7.31) [N5, N9]. The database decides about the committee switch. */
export function PrivacySection(props: PrivacySectionProps) {
  const t = useTranslations('settings')
  const tPrivacy = useTranslations('privacy')
  const tSignature = useTranslations('privacy.signature')
  const { value: editing, show, sheet } = useSheet<Signature>()
  const senior = props.grade !== null && props.grade >= 9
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
        onClick={() => show(props.signature)}
        data-testid="settings-signature"
      />
      <ListRow
        leading={<Art name="nametag" size={28} />}
        label={tSignature('pseudonym')}
        value={props.pseudonym}
        onClick={() => show('pseudonym')}
        data-testid="settings-pseudonym"
      />
      {senior && <CommitteeSwitch initial={props.committeeVisible} />}
      <ListRow
        leading={<Art name="scales" size={28} />}
        label={tPrivacy('guardianConsent')}
        value={tPrivacy(props.consentDate ? 'consentRecorded' : 'consentMissing')}
        sublabel={props.consentDate ?? undefined}
        data-testid="settings-consent"
      />
      {editing && <SignatureSheet {...props} start={editing} sheet={sheet} />}
    </SettingsSection>
  )
}

function CommitteeSwitch({ initial }: { initial: boolean }) {
  const t = useTranslations('privacy')
  const tErrors = useTranslations('errors')
  const tUi = useTranslations('ui')
  const [visible, setVisible] = useState(initial)
  const [refused, setRefused] = useState<'consent' | 'membership' | null>(null)
  const [pending, act] = useAct()
  const [asking, ask] = useAct()
  const toast = useToast()

  const flip = (next: boolean) => {
    setRefused(null)
    void act(() => setCommitteeVisibility({ visible: next }), {
      done: tUi('saved'),
      onOk: () => setVisible(next),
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
          <Toggle checked={visible} disabled={pending} onCheckedChange={flip} data-testid="settings-committee-toggle" />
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
          {tErrors('guardian_consent_required')}
        </Notice>
      )}
      {refused === 'membership' && (
        <Notice tone="info" className="my-3">
          {tErrors('only_verified_students')}
        </Notice>
      )}
    </>
  )
}

function SignatureSheet({ start, sheet, ...me }: PrivacySectionProps & { start: Signature; sheet: SheetState }) {
  const t = useTranslations('settings')
  const tSignature = useTranslations('privacy.signature')
  const tUi = useTranslations('ui')
  const router = useRouter()
  const [display, setDisplay] = useState(start)
  const [pseudonym, setPseudonym] = useState(me.pseudonym)
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()
  return (
    <FormSheet
      {...sheet}
      art="wand"
      title={tSignature('title')}
      submitLabel={t('save')}
      submitTestId="settings-signature-save"
      pending={pending}
      onSubmit={() =>
        act(() => saveSignature({ display, pseudonym }), {
          done: tUi('saved'),
          onOk: () => {
            sheet.onClose()
            router.refresh() // onboarding shares this action, so it does not refresh the page itself
          },
          onError: (e, text) => {
            if (e.field !== 'pseudonym') return false
            setError(text)
            return true
          },
        })
      }
    >
      <SignaturePicker
        value={display}
        onChange={setDisplay}
        pseudonym={pseudonym}
        onPseudonym={(v) => {
          setPseudonym(v)
          setError(undefined)
        }}
        pseudonymError={error}
        name={me.displayName}
        junior={me.grade !== null && me.grade < 9}
      />
    </FormSheet>
  )
}
