import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { brand } from '@/config/brand'
import { SignupRole, SignupScreen } from '@/features/auth/components/signup-screen'
import { isSelfServiceRole, onboardingHref, roleHome, safeNext } from '@/lib/auth/routes'
import { getViewer } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('auth'))('signUpTitle')} · ${brand.name}` }
}

export default async function SignupPage({ searchParams }: PageProps<'/signup'>) {
  const { role, src, next: asked } = await searchParams
  const next = typeof asked === 'string' ? safeNext(asked) : undefined
  const viewer = await getViewer()
  if (viewer) redirect(viewer.onboarded ? (next ?? roleHome(viewer)) : onboardingHref(role))
  if (!isSelfServiceRole(role)) return <SignupRole />
  return <SignupScreen key={role} role={role} showcase={src === 'showcase'} next={next} />
}
