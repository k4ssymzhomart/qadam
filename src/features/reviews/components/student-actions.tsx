'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { decideStudent } from '../decide-student'

/** Is this one of ours? Every teacher of the school may answer for a waiting student (docs/02 §7.17, §7.34) [N9]. */
export function StudentActions({ id, name }: { id: string; name: string }) {
  const t = useTranslations('teacher')
  const tUi = useTranslations('ui')
  const { value: asking, show, close, sheet } = useSheet<true>()
  const [pending, act] = useAct()
  const decide = (verified: boolean) =>
    act(() => decideStudent({ userId: id, verified }), {
      done: verified ? t('school.studentConfirmed') : tUi('done'),
      onOk: close,
      // The row goes, and the question with it: said on the page, the message stays
      onError: ({ key }) => {
        if (key === 'admin.alreadyDecided') close()
      },
    })
  return (
    <>
      <Button
        variant="soft"
        size="sm"
        loading={pending && !asking}
        aria-label={t('inbox.confirmNamed', { name })}
        onClick={() => void decide(true)}
        data-testid="inbox-student-confirm"
      >
        {t('school.confirm')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        aria-label={t('inbox.notOursNamed', { name })}
        onClick={() => show(true)}
        data-testid="inbox-student-decline"
      >
        {t('school.notOurs')}
      </Button>
      {asking && (
        <ConfirmSheet
          {...sheet}
          art="search-speech"
          title={t('school.notOursTitle')}
          body={t('school.notOursBody')}
          confirmLabel={t('school.notOurs')}
          onConfirm={() => decide(false)}
        />
      )}
    </>
  )
}
