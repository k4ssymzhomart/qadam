'use client'
import { useTranslations } from 'next-intl'
import { FocusedStep } from '@/components/shell/focused-step'
import { useEmailCode, type SentEmail } from './use-email-code'

type CodeStepProps = {
  sent: SentEmail
  password?: string
  next?: string
  role?: string
  onChangeEmail: () => void
}

/** The code step of `/login` and `/signup` (docs/02 §7.2). */
export function CodeStep(props: CodeStepProps) {
  const t = useTranslations('auth')
  const step = useEmailCode(props)
  return (
    <FocusedStep
      step="code"
      art="lock"
      flow={t('codeTitle')}
      back={props.onChangeEmail}
      progress={{ total: 2, current: 2 }}
      title={step.title}
      body={step.body}
      onSubmit={step.submit}
      primary={step.primary}
      secondary={step.secondary}
      data-testid="auth-code-step"
    >
      {step.field}
    </FocusedStep>
  )
}
