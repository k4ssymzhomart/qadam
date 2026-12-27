'use client'
import { useTranslations } from 'next-intl'
import { useId, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { DateTimeField } from '@/components/ui/date-time-field'
import { Glyph } from '@/components/ui/glyph'
import { ListRow } from '@/components/ui/list-row'
import { NumberTile } from '@/components/ui/number-tile'
import { OptionRow } from '@/components/ui/option-row'
import { TextArea } from '@/components/ui/text-area'
import { Toggle } from '@/components/ui/toggle'
import { REVIEW_MARKS, type ReviewFieldErrors, type ReviewValues } from '@/features/reviews/schemas'
import { FieldGroup } from '@/features/volunteer/components/form-fields'
import { useMessage } from '@/i18n/use-message'
import { insertPhrase, type ReviewDraft } from './review-draft'

/**
 * `decide`: a work that waits for a decision · `reopen`: a reviewed one goes back, so only the comment is asked ·
 * `defence`: a reviewed one was defended, so only the switch and the date
 */
export type ReviewMode = 'decide' | 'reopen' | 'defence'

type ReviewFieldsProps = {
  mode: ReviewMode
  values: ReviewValues
  /** `YYYY-MM-DD`; empty on the server */
  today: string
  errors: ReviewFieldErrors
  onChange: ReviewDraft['change']
}

/** Without a form around them: `ReviewPanel` puts them into its sheet or its pane. */
export function ReviewFields({ mode, values, today, errors, onChange }: ReviewFieldsProps) {
  const t = useTranslations('teacher.review')
  const tProjects = useTranslations('projects')
  const message = useMessage()
  const switchError = useId()
  const date = useRef<HTMLDivElement>(null)
  const errorOf = (field: keyof ReviewFieldErrors) => {
    const error = errors[field]
    return error && message(error.key, error.values)
  }
  const { decision, defended } = values
  const day = values.defendedOn ?? ''
  const accepted = decision === 'reviewed'

  return (
    <>
      {mode === 'decide' && (
        <FieldGroup radio legend={t('decision')}>
          <div className="flex flex-col gap-2">
            {(['reviewed', 'needs_revision'] as const).map((one) => (
              <OptionRow
                key={one}
                type="radio"
                name="review-decision"
                inputValue={one}
                label={tProjects(`status.${one}`)}
                checked={decision === one}
                onChange={() => onChange('decision', one)}
                data-testid={`review-decision-${one}`}
              />
            ))}
          </div>
        </FieldGroup>
      )}
      {mode === 'decide' && accepted && (
        <FieldGroup radio legend={t('mark')} error={errorOf('grade')}>
          {/* Five in a row; with very large text as many as stay 44 px wide */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-2">
            {REVIEW_MARKS.map((mark, i) => (
              <NumberTile
                key={mark}
                name="review-mark"
                value={mark}
                ariaLabel={tProjects('mark', { mark: String(mark) })}
                selected={values.grade === mark}
                onChange={() => onChange('grade', mark)}
                // A group cannot hold the focus itself
                data-invalid={(i === 0 && errors.grade !== undefined) || undefined}
                data-testid={`review-mark-${mark}`}
              />
            ))}
          </div>
        </FieldGroup>
      )}
      {mode !== 'defence' && (
        <CommentField
          value={values.comment ?? ''}
          onChange={(comment) => onChange('comment', comment)}
          optional={accepted}
          error={errorOf('comment')}
        />
      )}
      {accepted && (
        <div className="flex flex-col gap-3">
          <div>
            <ListRow
              label={t('defence')}
              trailing="toggle"
              trailingContent={
                <Toggle
                  checked={defended}
                  onCheckedChange={(on) => {
                    flushSync(() => onChange('defended', on))
                    // It comes under the button, which is always in sight: nobody signs a day that they have not seen
                    if (on) date.current?.scrollIntoView?.({ block: 'nearest' })
                  }}
                  aria-describedby={errors.defended ? switchError : undefined}
                  data-invalid={errors.defended ? true : undefined}
                  data-autofocus={mode === 'defence' || undefined}
                  data-testid="review-defence-toggle"
                />
              }
            />
            {errors.defended && (
              <p id={switchError} className="mt-1.5 flex items-start gap-1.5 text-small text-danger-ink">
                <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
                <span>{errorOf('defended')}</span>
              </p>
            )}
          </div>
          {defended && (
            <div ref={date} className="scroll-mb-4">
              <DateTimeField
                type="date"
                label={t('defenceDate')}
                hint={t('defenceHelper')}
                // A day that has not come yet is said at once: the picker of a phone lets it through
                error={today && day > today ? t('dateInFuture') : errorOf('defendedOn')}
                value={day}
                max={today || undefined}
                onChange={(event) => onChange('defendedOn', event.target.value)}
                data-testid="review-defence-date"
              />
            </div>
          )}
        </div>
      )}
    </>
  )
}

type CommentFieldProps = {
  value: string
  onChange: (comment: string) => void
  optional: boolean
  error?: string
}

/** The comment with the ready phrases under it. They are written to the student and only ever add to the text. */
function CommentField({ value, onChange, optional, error }: CommentFieldProps) {
  const t = useTranslations('teacher.review')
  const area = useRef<HTMLTextAreaElement>(null)
  const caret = useRef<number | null>(null) // null: nobody has been in the field yet, so a phrase goes to the end
  const phrases = {
    sources: t('chipSources'),
    template: t('chipTemplate'),
    pii: t('chipPii'),
    great: t('chipGreat'),
  }
  const keepCaret = ({ currentTarget }: { currentTarget: HTMLTextAreaElement }) => {
    caret.current = currentTarget.selectionEnd
  }
  const add = (phrase: string) => {
    if (value.includes(phrase)) return
    const next = insertPhrase(value, phrase, caret.current ?? value.length)
    caret.current = next.caret
    flushSync(() => onChange(next.text))
    // Only in a field that is being typed in: WebKit would open the keyboard for it
    if (document.activeElement === area.current) area.current?.setSelectionRange(next.caret, next.caret)
  }
  return (
    <div className="flex flex-col gap-3">
      <TextArea
        ref={area}
        label={t('commentForStudent')}
        optional={optional}
        error={error}
        value={value}
        onChange={(event) => {
          keepCaret(event)
          onChange(event.target.value)
        }}
        onSelect={keepCaret}
        onBlur={keepCaret}
        data-testid="review-comment"
      />
      <ChipGroup selection="none" legend={t('chips')}>
        {Object.entries(phrases).map(([key, phrase]) => (
          <Chip
            key={key}
            label={phrase}
            aria-disabled={value.includes(phrase) || undefined}
            className="aria-disabled:opacity-40"
            onMouseDown={(event) => event.preventDefault()} // who is typing goes on typing
            onClick={() => add(phrase)}
            data-testid={`review-chip-${key}`}
          />
        ))}
      </ChipGroup>
    </div>
  )
}
