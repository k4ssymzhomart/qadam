import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { getViewer, type Viewer } from '@/lib/auth/viewer'

/**
 * Who has `/verify` as tab 3 (P5-S21): a committee member with a live seat. null for everybody else, and also when the
 * profile cannot be read: the page is public, so it never fails for that.
 */
export async function committeeOnVerify(): Promise<Viewer | null> {
  try {
    const viewer = await getViewer()
    return viewer?.isCommittee && !viewer.deletionRequestedAt ? viewer : null
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}
