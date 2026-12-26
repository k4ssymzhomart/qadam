// What the database has in the fields of the form. One read gives the texts and the version they belong to: the form starts
// from it, and a save that comes too late is answered with it.
import type { Database } from '@/lib/supabase/types'
import type { DraftValues } from './draft-copy'
import { readWorkLinks } from './links'

type Works = Database['public']['Tables']['works']['Row']
export const DRAFT_COLUMNS =
  'type, title, summary, body, subject, tags, links, visibility, author_display, updated_at' as const

export const draftOf = (
  row: Pick<
    Works,
    'type' | 'title' | 'summary' | 'body' | 'subject' | 'tags' | 'links' | 'visibility' | 'author_display'
  >,
): DraftValues => ({
  type: row.type,
  title: row.title,
  description: row.body ?? row.summary ?? '',
  subject: row.subject ?? '',
  tags: row.tags,
  links: readWorkLinks(row.links),
  visibility: row.visibility,
  authorDisplay: row.author_display,
})
