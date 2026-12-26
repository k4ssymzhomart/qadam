'use server'
// One search over everything a person may see (P5-S14, docs/03 §15.1). The database decides what comes back and in which
// order; here its addresses become screens that this role can open. What somebody types is neither logged nor counted.
import { getLocale } from 'next-intl/server'
import { formError } from '@/features/works/field-errors'
import type { Client } from '@/features/works/queries'
import type { Locale } from '@/i18n/locales'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import { resultHref } from './result-href'
import { searchSchema } from './schemas'
import { SEARCH_SECTIONS, type SearchGroup, type SearchHit, type SearchSection } from './types'

const PER_SECTION = 10

/** «Люди» are for those who work with students, never for students (N9). */
const seesPeople = (viewer: Viewer) => viewer.isStaff || viewer.isCommittee || viewer.isAdmin
/** A teacher whom the school has not confirmed has no staff screens yet and finds only what is public: they open it there. */
const readsAs = (viewer: Viewer): Viewer['role'] =>
  (viewer.role === 'teacher' || viewer.role === 'school_admin') && !viewer.isStaff ? 'committee' : viewer.role

/** A student comes as «10 · python дизайн», without skills as «10 · ». */
function about(subtitle: string, locale: Locale): string | null {
  const [, grade, skills] = /^(\d{1,2}) · (.*)$/.exec(subtitle) ?? []
  return (grade ? [formatGrade(Number(grade), locale), skills].filter(Boolean).join(' · ') : subtitle.trim()) || null
}

type Row = { section: string; id: string }
/**
 * The admin finds drafts and what is only for a school as well, and opens the showcase like everybody without a school: what
 * is not in it has no page for them, so the row is no link.
 */
async function outsideShowcase(supabase: Client, rows: Row[]): Promise<Set<string>> {
  const idsOf = (section: SearchSection) => rows.filter((row) => row.section === section).map((row) => row.id)
  const found = { initiatives: idsOf('initiatives'), works: idsOf('works') }
  const [initiatives, works] = await Promise.all([
    supabase
      .from('initiatives')
      .select('id')
      .in('id', found.initiatives)
      .in('status', ['published', 'completed'])
      .eq('visibility', 'public'),
    supabase
      .from('works')
      .select('id')
      .in('id', found.works)
      .eq('status', 'reviewed')
      .eq('visibility', 'public')
      .eq('is_hidden', false)
      .eq('public_hold', false),
  ])
  const shown = new Set([...(initiatives.data ?? []), ...(works.data ?? [])].map((row) => row.id))
  return new Set([...found.initiatives, ...found.works].filter((id) => !shown.has(id)))
}

/** Groups in the order of the screen, each with its best results first; a section without results is absent. */
export async function searchAll(input: unknown): Promise<ActionResult<SearchGroup[]>> {
  const parsed = searchSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: formError(parsed.error) }
  const { q, section } = parsed.data
  const viewer = await requireViewer()
  const sections = SEARCH_SECTIONS.filter(
    (one) => (section === 'all' || section === one) && (one !== 'profiles' || seesPeople(viewer)),
  )
  if (sections.length === 0) return { ok: true, data: [] }

  const [supabase, locale] = await Promise.all([createClient(), getLocale() as Promise<Locale>])
  const { data, error } = await supabase.rpc('global_search', {
    p_query: q,
    p_sections: sections,
    p_limit: PER_SECTION,
  })
  if (error) {
    console.error({ scope: 'search.all', code: error.code })
    return { ok: false, error: dbError(error) }
  }
  const closed = viewer.isAdmin ? await outsideShowcase(supabase, data) : null
  const groups = new Map<SearchSection, SearchHit[]>()
  for (const row of data) {
    const found = sections.find((one) => one === row.section)
    if (!found) continue
    const hits = groups.get(found) ?? []
    hits.push({
      id: row.id,
      title: row.title,
      subtitle: found === 'profiles' ? about(row.subtitle, locale) : row.subtitle.trim() || null,
      href: closed?.has(row.id) ? null : resultHref(found, row, readsAs(viewer)),
    })
    groups.set(found, hits)
  }
  return { ok: true, data: [...groups].map(([name, hits]) => ({ section: name, hits })) }
}
