'use client'
import { useId } from 'react'
import { Glyph } from '@/components/ui/glyph'
import { OptionRow } from '@/components/ui/option-row'

type ChoiceGroupProps = {
  name: string
  legend: string
  options: readonly { id: string; label: string; description?: string | null }[]
  value: string | null
  onChange: (id: string) => void
  /** Above the options: under a long list it would be out of sight on a phone */
  error?: string
  /** Of every option, together with its `data-id` */
  testId: string
}

/** One of several, a role or a person, as rows to tap. */
export function ChoiceGroup({ name, legend, options, value, onChange, error, testId }: ChoiceGroupProps) {
  const errorId = useId()
  return (
    <fieldset role="radiogroup" aria-describedby={error ? errorId : undefined} className="min-w-0">
      <legend className="mb-2 text-small text-muted">{legend}</legend>
      {error && (
        <p id={errorId} className="mb-2 flex items-start gap-1.5 text-small text-danger-ink">
          <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
          <span>{error}</span>
        </p>
      )}
      <div className="flex flex-col gap-2">
        {options.map(({ id, label, description }, i) => (
          <OptionRow
            key={id}
            type="radio"
            name={name}
            inputValue={id}
            label={label}
            description={description}
            checked={value === id}
            onChange={() => onChange(id)}
            // A group cannot hold the focus itself
            data-invalid={i === 0 && error ? true : undefined}
            data-testid={testId}
            data-id={id}
          />
        ))}
      </div>
    </fieldset>
  )
}
