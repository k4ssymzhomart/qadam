'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { ListRow } from '@/components/ui/list-row'
import type { WorkForm, WorkPage } from '../types'
import { PrivacySheet } from './privacy-sheet'

type WorkPrivacyProps = {
  work: Pick<WorkPage, 'id' | 'visibility' | 'authorDisplay' | 'author' | 'status'>
  /** null for a teammate: only the author signs */
  signature: WorkForm['signature']
  young?: boolean
  hasTeam: boolean
  hasFiles: boolean
}

/** «Кто увидит работу»: who reads it and under which name; the sheet changes both in every status (P4-S4, N5). */
export function WorkPrivacy({ work, signature, young, hasTeam, hasFiles }: WorkPrivacyProps) {
  const t = useTranslations('projects')
  const tSignature = useTranslations('privacy.signature')
  const [open, setOpen] = useState(false)
  const { id, visibility, authorDisplay, author, status } = work
  const reviewed = status === 'reviewed'

  const who = {
    private: t('visibility.private'),
    school: t('visibility.school'),
    public: t('visibility.public'),
  }[visibility]
  const signedAs = {
    // The page of a teammate knows the author by name, not the pseudonym
    pseudonym: signature
      ? t('builder.signaturePseudonym', { pseudonym: signature.pseudonym })
      : tSignature('pseudonym'),
    name: signature?.name ?? author ?? tSignature('hidden'),
    anonymous: t('builder.signatureAnonymous'),
  }[authorDisplay]

  return (
    <>
      {/* Alone in its group, so without a divider */}
      <div>
        <ListRow
          label={t('whoSees')}
          value={who}
          sublabel={
            <>
              {t('signature')}: {signedAs}
              {visibility === 'public' && !reviewed && <span className="block">{t('showcaseAfterReview')}</span>}
            </>
          }
          onClick={() => setOpen(true)}
          data-testid="work-privacy"
        />
      </div>
      <PrivacySheet
        open={open}
        onClose={() => setOpen(false)}
        workId={id}
        visibility={visibility}
        authorDisplay={authorDisplay}
        signature={signature}
        young={young}
        hasTeam={hasTeam}
        hasFiles={hasFiles}
        reviewed={reviewed}
      />
    </>
  )
}
