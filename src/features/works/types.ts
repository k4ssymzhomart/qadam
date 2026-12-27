// What the works queries hand to the components. The server formats dates, sizes and names (docs/03 §10.4), so the client
// components only see strings. Storage paths stay on the server: a browser asks for a signed link by the file's id, and a
// viewer who may not see the original names gets «Файл 2 · PDF» (N5).
import type { ArtName } from '@/config/art'
import type { Database } from '@/lib/supabase/types'

type Enums = Database['public']['Enums']
export type WorkType = Enums['work_type']
export type WorkStatus = Enums['work_status']
export type WorkVisibility = Enums['visibility']
export type AuthorDisplay = Enums['author_display']

export type WorkLinkKind = 'video' | 'repo' | 'other'
/** `label` is the domain, worked out from the address on every read: a stored label could say anything. */
export type WorkLink = { url: string; label: string; kind: WorkLinkKind }

export type WorkFileKind = 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'image'
export type WorkFileItem = {
  id: string
  /** 1, 2, 3… as the database counts them */
  position: number
  /** The original name, or «Файл 2 · PDF» when this viewer may not see it */
  name: string
  kind: WorkFileKind
  /** «2,4 МБ» */
  sizeLabel: string
  /** Images only, signed for an hour */
  thumbUrl: string | null
}
/** The same row in the builder, the editor and the sheet with the final materials */
export type EditableFile = WorkFileItem & { sizeBytes: number }

/** docs/02 §5.7.2. Never a mark. */
export type WorkCardItem = {
  id: string
  href: string
  type: WorkType
  title: string
  /** In the reader's language, or as written when it is not one of our keys */
  subject: string | null
  coverUrl: string | null
  /** As the database resolved it; null reads «Автор скрыт». Not shown in `mine`. */
  author: string | null
  /** Only in `mine` */
  status: WorkStatus | null
  /** «3 файла · 12 дек.» */
  meta: string | null
  /** Only in `mine`: when it last moved, for the table of the desktop */
  updated?: string
  /** The raw role title a recruiting team looks for: «Ищут: дизайнер» */
  wanted: string | null
}

export type WorkTimelineKind = 'created' | 'submitted' | 'needs_revision' | 'reviewed' | 'defended'
export type WorkTimelineItem = { kind: WorkTimelineKind; date: string }
export type WorkFeedback = {
  decision: 'reviewed' | 'needs_revision'
  reviewer: string | null
  comment: string | null
  /** The mark, only for the author and the team */
  grade: number | null
  date: string
}
/** The small card behind the name of a work signed with the name */
export type AuthorCard = { name: string; avatar: ArtName | null; grade: string | null; skills: string[] }

/** What only the author and the teammates see on /projects/[id] */
export type OwnWork = {
  /** Only the author changes the signature and deletes the draft */
  isAuthor: boolean
  canEdit: boolean
  /** `revision_count` + 1 */
  round: number
  timeline: WorkTimelineItem[]
  feedback: WorkFeedback | null
  /** `reports`: until the school decides. Else the school has hidden it; `reason` is null once the notification is gone */
  hidden: 'reports' | { reason: string | null } | null
  team: { id: string; name: string; members: { name: string; avatar: ArtName | null }[]; total: number } | null
  /** `open`: it takes materials now, and the team hands them in on the page of the hackathon */
  hackathon: { id: string; title: string; open: boolean } | null
  /** Handed in to a hackathon: it can no longer be withdrawn (P4, G5) */
  final: boolean
  /** A certificate of the defence is mine */
  hasCertificate: boolean
}
export type WorkPage = {
  id: string
  type: WorkType
  title: string
  description: string
  subject: string | null
  tags: string[]
  links: WorkLink[]
  files: WorkFileItem[]
  coverUrl: string | null
  status: WorkStatus
  visibility: WorkVisibility
  /** A public work that somebody has reported: the showcase has no page of it until the school has decided */
  held?: true
  authorDisplay: AuthorDisplay
  /** null reads «Автор скрыт» */
  author: string | null
  authorCard: AuthorCard | null
  defended: boolean
  /** «12 дек. 2026» */
  reviewedOn: string | null
  school: string
  /** To readers outside the team: a role it still looks for, on the way to its page */
  wanted: { teamId: string; role: string } | null
  /** null for schoolmates and everybody else */
  own: OwnWork | null
}

/** /explore/works/[id]: from `showcase_work` alone */
export type PublicWork = Omit<
  WorkPage,
  'status' | 'visibility' | 'held' | 'authorDisplay' | 'authorCard' | 'wanted' | 'own'
>

/** What the builder and the editor start from. Empty strings mean «not filled in yet». */
export type WorkFormValues = {
  id: string | null
  type: WorkType | null
  title: string
  description: string
  /** A key of WORK_SUBJECTS, '' or an old free text */
  subject: string
  tags: string[]
  links: WorkLink[]
  visibility: WorkVisibility
  authorDisplay: AuthorDisplay
  reviewerId: string | null
}
export type WorkForm = {
  /** Whoever has it open: what they type stays on this device under their id, and it is sent nowhere */
  viewerId: string
  values: WorkFormValues
  /** `updated_at` of the row that `values` come from; null without one */
  version: string | null
  status: WorkStatus | null
  files: EditableFile[]
  hasCover: boolean
  /** Signature options. null for a teammate: only the author signs. `young`: grades 5–8 or no grade yet. */
  signature: { pseudonym: string; name: string; young: boolean } | null
  /** Outsiders never read the name of the author. A teammate learns it only of a work that is signed with it. */
  young: boolean
  /** As the readers of the work see it, for a teammate */
  author: string | null
  team: { id: string; name: string } | null
  /** Somebody else is in the team. They may add a file while this page is open, and it does not hear of it. */
  withOthers: boolean
  hackathon: { id: string; title: string } | null
  /** The hackathon that takes this work of a team now: it is handed in there and not sent to a teacher */
  handInAt: string | null
  reviewers: { id: string; name: string; meta: string | null }[]
  /** What all my files take, for the 100 MB limit */
  usedBytes: number
  round: number
  /** What the teacher has said last, for whoever works on it now */
  feedback: WorkFeedback | null
  final: boolean
}
