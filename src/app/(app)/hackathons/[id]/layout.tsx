import { InboxShell } from '@/features/reviews/components/inbox-shell'
import { requireOnboarded } from '@/lib/auth/viewer'

/** Every role reads a hackathon in its own shell: students, the school that organises it, and the committee (P4 §6). */
export default async function HackathonLayout({ children }: LayoutProps<'/hackathons/[id]'>) {
  return <InboxShell viewer={await requireOnboarded()}>{children}</InboxShell>
}
