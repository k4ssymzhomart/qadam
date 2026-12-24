import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { brand } from '@/config/brand'
import { LoginScreen } from '@/features/auth/components/login-screen'
import { isSelfServiceRole, onboardingHref, roleHome, safeNext } from '@/lib/auth/routes'
import { getViewer } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('auth'))('signIn')} · ${brand.name}` }
}

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const sp = await searchParams
  const next = typeof sp.next === 'string' ? safeNext(sp.next) : undefined
  const role = isSelfServiceRole(sp.role) ? sp.role : undefined
  const viewer = await getViewer()
  if (viewer) redirect(viewer.onboarded ? (next ?? roleHome(viewer)) : onboardingHref(role))
  return (
    <LoginScreen
      next={next}
      role={role}
      errorCode={typeof sp.error === 'string' ? sp.error : undefined}
      reset={sp.view === 'reset'}
    />
  )
}
