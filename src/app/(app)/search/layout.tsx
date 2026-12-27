import { FocusedPage } from '@/components/shell/focused-page'
import { InboxShell } from '@/features/reviews/components/inbox-shell'
import { requireViewer } from '@/lib/auth/viewer'

/** On a phone the search stands alone, with «Отмена» instead of the tabs (docs/02 §6.2 rule 4); the rail stays beside it. */
export default async function SearchLayout({ children }: LayoutProps<'/search'>) {
  return (
    <InboxShell viewer={await requireViewer()}>
      <FocusedPage phoneOnly>{children}</FocusedPage>
    </InboxShell>
  )
}
