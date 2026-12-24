'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/text-field'
import { suggestEmail } from '../email'

type EmailFieldProps = { value: string; onChange: (email: string) => void; error?: string; 'data-testid': string }

/** The email input of every sign-in form, with a one-tap fix for «gmial.com». */
export function EmailField({ value, onChange, error, ...rest }: EmailFieldProps) {
  const t = useTranslations('auth')
  const suggestion = suggestEmail(value.trim())
  return (
    <div className="flex flex-col items-start">
      <TextField
        label={t('email')}
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        enterKeyHint="go"
        value={value}
        error={error}
        onChange={(e) => onChange(e.target.value)}
        className="w-full"
        {...rest}
      />
      {suggestion && (
        <Button variant="ghost" className="-ml-4" onClick={() => onChange(suggestion)} data-testid="auth-typo">
          {t('typo', { suggestion })}
        </Button>
      )}
    </div>
  )
}
