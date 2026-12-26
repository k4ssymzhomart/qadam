'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { useMessage } from '@/i18n/use-message'
import { useAct } from '@/lib/use-act'
import { setWorkPrivacy } from '../actions'
import { hidesName, surnameError } from '../schemas'
import type { AuthorDisplay, WorkForm, WorkVisibility } from '../types'
import { SignatureField, VisibilityField } from './privacy-fields'
import { SurnameBox } from './surname-box'

type PrivacySheetProps = {
  open: boolean
  onClose: () => void
  onAfterClose?: () => void
  workId: string
  /** What is saved now */
  visibility: WorkVisibility
  authorDisplay: AuthorDisplay
  /** null for a teammate, who changes the visibility only */
  signature: WorkForm['signature']
  /** Of `WorkForm`. The signature says it, too; without either the server asks. */
  young?: boolean
  hasTeam: boolean
  hasFiles: boolean
  reviewed: boolean
}

/** «Кто увидит работу» on the page of a work, in every status (P4-S4): visibility and, for the author, the signature. */
export function PrivacySheet({ onAfterClose, ...props }: PrivacySheetProps) {
  const [round, setRound] = useState(0) // every opening starts from what is saved
  const act = useAct()
  return (
    <PrivacyForm
      key={round}
      {...props}
      act={act}
      onAfterClose={() => {
        setRound((n) => n + 1)
        onAfterClose?.()
      }}
    />
  )
}

function PrivacyForm({
  open,
  onClose,
  onAfterClose,
  workId,
  signature,
  young = signature?.young ?? false,
  hasTeam,
  hasFiles,
  reviewed,
  act: [pending, act],
  ...saved
}: PrivacySheetProps & { act: ReturnType<typeof useAct> }) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  const message = useMessage()
  // Only the answers given here: after a save the page may bring the new values later than the sheet has closed
  const [chosen, setChosen] = useState<{ visibility?: WorkVisibility; authorDisplay?: AuthorDisplay }>({})
  const visibility = chosen.visibility ?? saved.visibility
  const authorDisplay = chosen.authorDisplay ?? saved.authorDisplay
  const [noSurname, setNoSurname] = useState(false)
  const [error, setError] = useState<string>()
  // The page stops showing the name, but the files may still hold it (N5). The server looks at what is saved, and it may
  // know of a file, of a signature or of a grade that this page does not: then it asks, and so does the sheet.
  const [server, setServer] = useState({ asks: false, young: false })
  const hides = (signed: { visibility: WorkVisibility; authorDisplay: AuthorDisplay }) =>
    hidesName({ ...signed, young: young || server.young })
  const asksSurname = hides({ visibility, authorDisplay }) && (server.asks || (hasFiles && !hides(saved)))

  const submit = () => {
    if (asksSurname && !noSurname) return setError(message(surnameError(signature !== null)))
    const changed = {
      ...(visibility !== saved.visibility && { visibility }),
      ...(authorDisplay !== saved.authorDisplay && { authorDisplay }),
    }
    if (Object.keys(changed).length === 0) return onClose()
    return act(() => setWorkPrivacy({ workId, ...changed, ...(asksSurname && { noSurnameConfirmed: true }) }), {
      done: tUi('saved'),
      onOk: onClose,
      onError: ({ key, values, field }) => {
        if (field !== 'noSurname') return false
        setServer({ asks: true, young: authorDisplay === 'name' }) // under a name it asks for nothing else
        setError(message(key, values))
        return true
      },
    })
  }

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      size={signature ? 'tall' : 'auto'} // for a teammate there are three rows only
      title={t('whoSees')}
      submitLabel={t('save')}
      submitTestId="privacy-save"
      pending={pending}
      onSubmit={submit}
      data-testid="privacy-sheet"
    >
      <VisibilityField
        value={visibility}
        onChange={(next) => setChosen({ ...chosen, visibility: next })}
        reviewed={reviewed}
      />
      {signature ? (
        <SignatureField
          value={authorDisplay}
          onChange={(next) => setChosen({ ...chosen, authorDisplay: next })}
          signature={signature}
          hasTeam={hasTeam}
          visibility={visibility}
        />
      ) : (
        <p className="text-small text-muted">{t('privacyOnlyAuthor')}</p>
      )}
      {asksSurname && (
        <SurnameBox
          isAuthor={signature !== null}
          error={error}
          checked={noSurname}
          onChange={(e) => {
            setNoSurname(e.target.checked)
            setError(undefined)
          }}
        />
      )}
    </FormSheet>
  )
}
