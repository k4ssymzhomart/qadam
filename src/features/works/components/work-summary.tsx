'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import type { BuilderStep } from '../builder-place'
import type { DraftValues } from '../draft-copy'
import { workSubject } from '../schemas'
import { deriveSummary } from '../summary'
import type { WorkForm } from '../types'

type Row = 'type' | 'text' | 'subject' | 'files' | 'team' | 'visibility' | 'signature' | 'reviewer'
type WorkSummaryProps = Pick<WorkForm, 'signature'> & {
  values: DraftValues
  files: number
  /** More of them are on their way */
  uploading?: boolean
  team: string | null
  /** null: any teacher of the school */
  reviewer: string | null
  /** «Изменить» leads to the step with this answer; without it the list only tells */
  onChange?: (step: BuilderStep) => void
  /** Only these, where a page shows the rest in another way */
  only?: Row[]
}

/** Everything that was answered, one row each: the last step of the builder, and a work that nobody can change now. */
export function WorkSummary({
  values,
  files,
  uploading = false,
  team,
  signature,
  reviewer,
  onChange,
  only,
}: WorkSummaryProps) {
  const t = useTranslations('projects')
  const tSubjects = useTranslations('common.subjects')
  const tSignature = useTranslations('privacy.signature')
  const none = t('builder.notSet')
  const subject = workSubject(values.subject)
  const { links, tags, authorDisplay } = values

  const signed = () => {
    if (authorDisplay === 'anonymous') return t('builder.signatureAnonymous')
    if (!signature) return null // a teammate sees only his own names
    if (authorDisplay === 'name') return signature.name
    const { pseudonym } = signature
    return pseudonym ? t('builder.signaturePseudonym', { pseudonym }) : tSignature('pseudonym')
  }
  const attached = [
    files > 0 && t('filesCount', { n: files }),
    links.length > 0 && t('linksCount', { n: links.length }),
    uploading && t('builder.uploading'),
  ].filter((part) => part !== false)
  const rows: { row: Row; label: string; value: string | null; more?: string }[] = [
    { row: 'type', label: t('builder.typeLabel'), value: values.type && t(`type.${values.type}`) },
    {
      row: 'text',
      label: t('builder.title'),
      value: values.title.trim() || null,
      more: deriveSummary(values.description) ?? undefined,
    },
    {
      row: 'subject',
      label: t('builder.subject'),
      value: subject ? tSubjects(subject) : values.subject || null,
      more: tags.join(' · '),
    },
    {
      row: 'files',
      label: t('files.list'),
      value: attached.join(' · ') || null,
    },
    { row: 'team', label: t('team'), value: team ?? t('builder.noTeam') },
    { row: 'visibility', label: t('builder.visibilityLabel'), value: t(`visibility.${values.visibility}`) },
    { row: 'signature', label: t('signature'), value: signed() },
    { row: 'reviewer', label: t('builder.reviewer'), value: reviewer ?? t('builder.reviewerPool') },
  ]
  const stepOf = (row: Row): BuilderStep =>
    row === 'visibility' || row === 'signature' || row === 'reviewer' ? 'privacy' : row
  return (
    <ul data-testid="work-summary">
      {rows
        .filter(({ row }) => !only || only.includes(row))
        .map(({ row, label, value, more }) => (
          <ListRow
            key={row}
            as="li"
            variant="summary"
            label={<span className="text-small">{label}</span>}
            sublabel={
              <>
                <span className="block text-body-strong text-ink">{value ?? none}</span>
                {more && <span className="line-clamp-2">{more}</span>}
              </>
            }
            trailing={onChange ? 'button' : 'none'}
            trailingContent={
              onChange && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${t('builder.change')}: ${label}`}
                  onClick={() => onChange(stepOf(row))}
                >
                  {t('builder.change')}
                </Button>
              )
            }
          />
        ))}
    </ul>
  )
}
