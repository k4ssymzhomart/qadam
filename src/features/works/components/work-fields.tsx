'use client'
// The questions about a work: one after the other in the builder, together on one page in the editor (P4-S1, P4-S3, P4-S4).
import { useTranslations } from 'next-intl'
import { useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { ChoiceTile } from '@/components/ui/choice-tile'
import { Notice } from '@/components/ui/notice'
import { SelectField } from '@/components/ui/select-field'
import { TextArea } from '@/components/ui/text-area'
import { TextField } from '@/components/ui/text-field'
import { WORK_DESCRIPTION } from '@/config/limits'
import { WORK_SUBJECTS } from '@/config/subjects'
import { FieldGroup } from '@/features/volunteer/components/form-fields'
import { useMessage } from '@/i18n/use-message'
import type { DraftValues } from '../draft-copy'
import type { Asked, DraftText } from '../draft-merge'
import { workSubject } from '../schemas'
import { addWorkTags, type AddedTags } from '../tags'
import type { WorkForm, WorkType } from '../types'
import { OtherText } from './other-text'
import { SignatureField, VisibilityField } from './privacy-fields'

/** Every field that can be wrong, in the order of the form, and where the list of mistakes leads to */
export const FIELD_ID = {
  type: 'builder-type',
  title: 'builder-title',
  description: 'builder-description',
  subject: 'builder-subject',
  tags: 'builder-tag-input',
  files: 'builder-files',
  link: 'builder-files-link', // `FileManager` makes it from the one above
  reviewerId: 'builder-reviewer',
  noSurname: 'builder-no-surname',
} as const
export type WorkField = keyof typeof FIELD_ID

type FieldsProps = {
  values: DraftValues
  onChange: (values: Partial<DraftValues>) => void
  errors: Partial<Record<WorkField, string>>
}

const isEnter = (event: KeyboardEvent) => event.key === 'Enter' && !event.nativeEvent.isComposing

const TYPES = [
  { type: 'project', art: 'rocket' },
  { type: 'research', art: 'search-speech' },
] as const satisfies { type: WorkType; art: string }[]

export function TypeField({
  values,
  onChange,
  errors,
  hackathon,
}: FieldsProps & {
  /** Teams of a hackathon hand in a project, so there is nothing to choose */
  hackathon: WorkForm['hackathon']
}) {
  const t = useTranslations('projects')
  return (
    <>
      <FieldGroup radio legend={t('builder.typeLabel')} error={errors.type}>
        <div className="@container">
          <div className="grid grid-cols-2 gap-3 @max-[13rem]:grid-cols-1">
            {TYPES.map(({ type, art }, i) => (
              <ChoiceTile
                key={type}
                variant="stack"
                art={art}
                label={t(`type.${type}`)}
                name={FIELD_ID.type}
                value={type}
                selected={values.type === type}
                disabled={hackathon !== null && type !== 'project'}
                onChange={() => onChange({ type })}
                // A group cannot hold the focus itself
                {...(i === 0 && { id: FIELD_ID.type, 'data-invalid': errors.type ? true : undefined })}
                data-testid={`builder-type-${type}`}
              />
            ))}
          </div>
        </div>
      </FieldGroup>
      {hackathon && (
        <Notice tone="info" data-testid="builder-hackathon">
          {t('forHackathon', { title: hackathon.title })}
        </Notice>
      )}
    </>
  )
}

export function TextFields({
  values,
  onChange,
  errors,
  asked,
  onSettle,
}: FieldsProps & {
  /** The other text where somebody else has changed the same one */
  asked: Asked
  onSettle: (field: DraftText, stays: 'mine' | 'theirs') => void
}) {
  const t = useTranslations('projects.builder')
  const title = useRef<HTMLInputElement>(null)
  const description = useRef<HTMLTextAreaElement>(null)
  const other = (field: DraftText, input: RefObject<HTMLElement | null>) => {
    const text = asked[field]
    if (text === undefined) return null
    return (
      <OtherText
        label={t(field)}
        text={text}
        onSettle={(stays) => {
          onSettle(field, stays)
          input.current?.focus() // the button goes with the question
        }}
        data-testid={`other-${field}`}
      />
    )
  }
  return (
    <>
      <div className="flex flex-col gap-3">
        <TextField
          ref={title}
          id={FIELD_ID.title}
          label={t('title')}
          hint={t('titleHint')}
          error={errors.title}
          value={values.title}
          autoComplete="off"
          enterKeyHint="next"
          onChange={(event) => onChange({ title: event.target.value })}
          onKeyDown={(event) => {
            if (!isEnter(event)) return
            event.preventDefault()
            description.current?.focus()
          }}
          data-testid={FIELD_ID.title}
        />
        {other('title', title)}
      </div>
      <div className="flex flex-col gap-3">
        <TextArea
          ref={description}
          id={FIELD_ID.description}
          label={t('description')}
          hint={t('descriptionHint')}
          error={errors.description}
          counter={WORK_DESCRIPTION.max}
          value={values.description}
          onChange={(event) => onChange({ description: event.target.value })}
          data-testid={FIELD_ID.description}
        />
        {other('description', description)}
      </div>
    </>
  )
}

export type SubjectFieldsHandle = {
  /** A tag that is typed but not added yet is added now. When that is wrong, the field says why and has the focus. */
  takeTag: () => AddedTags
}

export function SubjectFields({
  values,
  onChange,
  errors,
  optional,
  ref,
}: FieldsProps & {
  /** Nobody asks for the subject of what a team makes at a hackathon */
  optional: boolean
  ref?: Ref<SubjectFieldsHandle>
}) {
  const t = useTranslations('projects.builder')
  const tSubjects = useTranslations('common.subjects')
  const message = useMessage()
  const input = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState<string>()
  const { tags } = values

  const add = () => {
    const added = addWorkTags(tags, typed)
    if (added.ok) {
      setTyped('')
      onChange({ tags: added.tags })
    } else {
      setWrong(message(added.key))
      input.current?.focus()
    }
    return added
  }
  useImperativeHandle(ref, () => ({ takeTag: () => (typed.trim() ? add() : { ok: true, tags }) }))

  /** The focus goes to the next tag; only the last one leads back to the field, which opens the keyboard of a phone. */
  const remove = (tag: string, chip: HTMLElement) => {
    const neighbour = chip.nextElementSibling ?? chip.previousElementSibling
    flushSync(() => onChange({ tags: tags.filter((one) => one !== tag) }))
    if (neighbour instanceof HTMLElement) neighbour.focus()
    else input.current?.focus()
  }

  return (
    <>
      <SelectField
        id={FIELD_ID.subject}
        label={t('subject')}
        optional={optional}
        placeholder={t('subjectPlaceholder')}
        options={WORK_SUBJECTS.map((key) => ({ value: key, label: tSubjects(key) }))}
        value={workSubject(values.subject) ?? undefined}
        error={errors.subject}
        onChange={(subject) => onChange({ subject })}
        data-testid={FIELD_ID.subject}
      />
      <FieldGroup legend={t('tagsLabel')}>
        <div className="flex flex-col gap-3">
          {tags.length > 0 && (
            <ChipGroup selection="none" legend={t('tags')}>
              {tags.map((tag) => (
                <Chip
                  key={tag}
                  removable
                  label={tag}
                  removeLabel={t('removeTag', { name: tag })}
                  onClick={(event) => remove(tag, event.currentTarget)}
                  data-testid="builder-tag"
                  data-id={tag}
                />
              ))}
            </ChipGroup>
          )}
          <TextField
            ref={input}
            id={FIELD_ID.tags}
            label={t('customTag')}
            hint={t('tagsHint')}
            error={wrong ?? errors.tags}
            value={typed}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(event) => {
              setTyped(event.target.value)
              setWrong(undefined)
            }}
            onKeyDown={(event) => {
              if (!isEnter(event)) return
              event.preventDefault() // the form around it
              if (typed.trim()) add()
            }}
            data-testid={FIELD_ID.tags}
          />
          <Button variant="soft" size="md" onClick={add} className="self-start" data-testid="builder-tag-add">
            {t('addTag')}
          </Button>
        </div>
      </FieldGroup>
    </>
  )
}

/** «Кто увидит работу»: the visibility, the signature (only the author's) and who reads it first. */
export function PrivacyFields({
  values,
  onChange,
  errors,
  signature,
  hasTeam,
  reviewers,
  reviewer,
  onReviewer,
}: FieldsProps & Pick<WorkForm, 'signature'> & Omit<ReviewerFieldProps, 'error'> & { hasTeam: boolean }) {
  const t = useTranslations('projects')
  return (
    <>
      <VisibilityField
        value={values.visibility}
        onChange={(visibility) => onChange({ visibility })}
        reviewed={false} // whatever can still be changed has not been accepted yet
      />
      {signature ? (
        <SignatureField
          value={values.authorDisplay}
          onChange={(authorDisplay) => onChange({ authorDisplay })}
          signature={signature}
          hasTeam={hasTeam}
          visibility={values.visibility}
        />
      ) : (
        <p className="text-small text-muted">{t('privacyOnlyAuthor')}</p>
      )}
      <ReviewerField reviewers={reviewers} reviewer={reviewer} onReviewer={onReviewer} error={errors.reviewerId} />
    </>
  )
}

type ReviewerFieldProps = Pick<WorkForm, 'reviewers'> & {
  /** null: any teacher of the school */
  reviewer: string | null
  onReviewer: (id: string | null) => void
  error?: string
}
/** «Кому на проверку»: also in the sheet on the page of a draft */
export function ReviewerField({ reviewers, reviewer, onReviewer, error }: ReviewerFieldProps) {
  const t = useTranslations('projects.builder')
  return (
    <SelectField
      id={FIELD_ID.reviewerId}
      label={t('reviewer')}
      options={[
        { value: '', label: t('reviewerPool') },
        ...reviewers.map(({ id, name, meta }) => ({ value: id, label: name, description: meta ?? undefined })),
      ]}
      value={reviewer ?? ''}
      error={error}
      onChange={(id) => onReviewer(id || null)}
      data-testid={FIELD_ID.reviewerId}
    />
  )
}
