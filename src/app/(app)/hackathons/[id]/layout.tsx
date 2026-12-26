import { ViewerShell } from '@/components/shell/no-access-screen'
import { requireOnboarded } from '@/lib/auth/viewer'

/** Every role reads a hackathon in its own shell: students, the school that organises it, and the committee (P4 §6). */
export default async function HackathonLayout({ children }: LayoutProps<'/hackathons/[id]'>) {
  return <ViewerShell viewer={await requireOnboarded()}>{children}</ViewerShell>
}
