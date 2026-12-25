import { redirect } from 'next/navigation'
import { ViewerShell } from '@/components/shell/no-access-screen'
import { requireOnboarded } from '@/lib/auth/viewer'

/** The shell stays while the list is read. Only students collect certificates. */
export default async function CertificatesLayout({ children }: LayoutProps<'/me/certificates'>) {
  const viewer = await requireOnboarded()
  if (viewer.role !== 'student') redirect('/me')
  return <ViewerShell viewer={viewer}>{children}</ViewerShell>
}
