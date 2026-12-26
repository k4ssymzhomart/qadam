'use client'
import { useTranslations } from 'next-intl'
import { useMessage } from '@/i18n/use-message'
import { cn } from '@/lib/cn'
import { askedFields, type DraftState } from '../draft-saver'

/** What became of the last thing that was typed, also read out. It keeps its height, so the buttons under it stay. */
export function SaveLine({ draft, saved }: { draft: DraftState; saved: string }) {
  const t = useTranslations('projects.builder')
  const message = useMessage()
  const { refusal } = draft
  const [asked] = Object.values(askedFields(draft.asked))
  const quiet = draft.save === 'idle' || draft.save === 'saved'
  const state = !quiet ? draft.save : asked ? 'asked' : draft.id && !draft.dirty ? 'saved' : 'idle'
  const text = {
    idle: '',
    asked: asked ? message(asked.key) : '',
    saving: t('saving'),
    saved,
    failed: t('saveFailed'),
    refused: refusal ? message(refusal.key, refusal.values) : '',
  }[state]
  return (
    <span
      role="status"
      className={cn(
        'block min-h-[1lh] text-center',
        (state === 'failed' || state === 'refused' || state === 'asked') && 'text-danger-ink',
      )}
      data-testid="save-line"
      data-state={state}
    >
      {text}
    </span>
  )
}
