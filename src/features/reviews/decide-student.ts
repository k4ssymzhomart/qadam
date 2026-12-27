'use server'
// «Подтвердить» and «Не наш ученик» in the inbox of a teacher (P5-S1) [N9, ROLE3]. The decision is P2's `verifyStudent`;
// here only: is there still something to decide? All teachers of the school have the same students in their inboxes, and the
// function in the database would take back a confirmation that a colleague has just given.
import { refresh } from 'next/cache'
import { verifyStudent } from '@/features/admin/actions'
import { StudentDecision } from '@/features/admin/schemas'
import { requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'

export async function decideStudent(input: unknown): Promise<ActionResult> {
  const { data: wish } = StudentDecision.safeParse(input)
  const viewer = await requireViewer()
  if (!wish || !viewer.isStaff) return verifyStudent(input) // it has the words for both

  const supabase = await createClient()
  const { data: student, error } = await supabase
    .from('profiles')
    .select('school_verified_at, profile_private!profile_private_user_id_fkey(membership_declined_at)')
    .eq('id', wish.userId)
    .maybeSingle()
  if (error) {
    console.error({ scope: 'inbox.student', code: error.code })
    return { ok: false, error: dbError(error) }
  }
  const confirmed = Boolean(student?.school_verified_at)
  if (student && !confirmed && !student.profile_private?.membership_declined_at) return verifyStudent(wish)

  refresh() // the row is from an older page
  return student && confirmed === wish.verified
    ? { ok: true, data: undefined }
    : { ok: false, error: { key: 'admin.alreadyDecided' } }
}
