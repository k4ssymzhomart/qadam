import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef } from 'react'
import { Notice } from './notice'

export type FieldError = { fieldId: string; message: string }

type ErrorSummaryProps = Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'title' | 'role'> & {
  /** One entry per invalid field, in form order; each links to `#fieldId`. */
  errors: FieldError[]
  /** For staff forms, which say «вы»; default ui.fieldsToCheck. */
  title?: string
}

/**
 * ErrorSummary (docs/02 §5.5.17): a danger `Notice` with `role="alert"` at the top of forms with more than four
 * fields, after a failed submit. The form moves focus to the first invalid field, not here (docs/02 §9).
 */
export function ErrorSummary({ errors, title, ...rest }: ErrorSummaryProps) {
  const t = useTranslations('ui')
  if (errors.length === 0) return null
  return (
    <Notice
      tone="danger"
      live="alert"
      title={title ?? t('fieldsToCheck', { n: errors.length })}
      data-testid="error-summary"
      {...rest}
    >
      <ul className="flex flex-col">
        {errors.map((error) => (
          <li key={error.fieldId}>
            <a
              href={`#${error.fieldId}`}
              className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:no-underline"
            >
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </Notice>
  )
}
