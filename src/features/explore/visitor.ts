// Who looks at the showcase. Nothing on these pages needs an account, so a profile that cannot be read is no reason to
// fail: the visitor then looks signed out, as in `PublicShell`.
import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { getViewer, type Viewer } from '@/lib/auth/viewer'

export async function getVisitor(): Promise<Viewer | null> {
  try {
    return await getViewer()
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}
