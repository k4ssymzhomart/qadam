'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { forgetLastPerson, handOverEmail, readSegment } from '../device'
import { AuthPanel } from './auth-panel'
import { useEmailCode, useSentEmail, type SentEmail } from './use-email-code'

type StepProps = { sent: SentEmail; role: string; onChangeEmail: () => void }

function CodeStep(props: StepProps) {
  const step = useEmailCode(props)
  const form = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(form)
  return (
    <form
      ref={form}
      noValidate
      data-testid="portal-code-step"
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        arm()
        step.submit()
      }}
      onInput={disarm}
    >
      <div className="flex flex-col gap-2">
        <h2 className="text-heading">{step.title}</h2>
        <p className="text-body text-muted">{step.body}</p>
      </div>
      {step.field}
      <div className="flex flex-col gap-3">
        {step.primary}
        {step.secondary}
      </div>
    </form>
  )
}

/** The portal's panel; after «Получить код на почту» the code step takes its place (P2-S3). */
export function PortalAuth() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const { sent, returned, openCode, changeEmail } = useSentEmail()
  useEffect(forgetLastPerson, [])
  if (sent) return <CodeStep sent={sent} role={readSegment()} onChangeEmail={changeEmail} />
  return (
    <AuthPanel
      variant="portal"
      email={email}
      onEmailChange={setEmail}
      focusEmail={returned}
      onCodeSent={openCode}
      onForgot={() => {
        handOverEmail(email)
        router.push('/login?view=reset')
      }}
    />
  )
}
