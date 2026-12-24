'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { AuthPanel } from './auth-panel'
import { useEmailCode, type SentEmail } from './use-email-code'
import { readSegment } from '../device'

type StepProps = { sent: SentEmail; role: string; onChangeEmail: () => void }

function CodeStep(props: StepProps) {
  const step = useEmailCode(props)
  return (
    <form
      noValidate
      data-testid="portal-code-step"
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        step.submit()
      }}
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
  const [sent, setSent] = useState<SentEmail | null>(null)
  if (sent) return <CodeStep sent={sent} role={readSegment()} onChangeEmail={() => setSent(null)} />
  return <AuthPanel variant="portal" onCodeSent={setSent} onForgot={() => router.push('/login?view=reset')} />
}
