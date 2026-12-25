import type { Category } from '@/config/categories'
import type { Signature } from './steps'

/** What the profile of an onboarded student already says, for the questions still open on this device. */
export type SavedStudent = {
  grade: number
  schoolName: string
  verified: boolean
  interests: Category[]
  signature: Signature
  committees: boolean
}

/** An active school with its name in the page's language. */
export type School = { id: string; slug: string; name: string; city: string | null }
