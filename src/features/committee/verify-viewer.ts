import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { getViewer, type Viewer } from '@/lib/auth/viewer'

/**
 * Whoever is signed in on `/verify`. null for a guest, and also when the profile cannot be read: the page is public, so it
 * never fails for that.
 */
export async function viewerOnVerify(): Promise<Viewer | null> {
  try {
    return await getViewer()
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}

/** Who has `/verify` as tab 3 (P5-S21): a committee member with a live seat. null for everybody else. */
export async function committeeOnVerify(): Promise<Viewer | null> {
  const viewer = await viewerOnVerify()
  return viewer?.isCommittee && !viewer.deletionRequestedAt ? viewer : null
}
