// For the tests of the builder and the editor: works as `getWorkForm` hands them over, and a stand-in for the file list.
import { act } from '@testing-library/react'
import { useEffect, useImperativeHandle, type Ref } from 'react'
import type { FileManagerHandle, FilesChange } from '@/features/works/components/file-manager'
import { DRAFT_FIELDS, pickFields, type DraftValues } from '@/features/works/draft-copy'
import type { EditableFile, WorkForm, WorkLink } from '@/features/works/types'

export const WORK = '50000000-0000-4000-a000-000000000001'
/** Whoever has the page open */
export const ME = '20000000-0000-4000-a000-000000000001'
export const TEACHER = '10000000-0000-4000-a000-000000000002'
/** When the draft was last changed before the page was read */
export const VERSION = '2026-12-20T07:00:00+00:00'
export const LONG =
  'Мы взяли пробы воды в пяти местах и сравнили их по прозрачности, запаху и кислотности. Рядом с дорогой вода мутнее.'
export const GITHUB: WorkLink = { url: 'https://github.com/eco/water', label: 'github.com', kind: 'repo' }

type Over = Partial<Omit<WorkForm, 'values'>> & { values?: Partial<WorkForm['values']> }
/** Nothing is filled in yet */
export const newWork = ({ values, ...over }: Over = {}): WorkForm => ({
  viewerId: ME,
  values: {
    id: null,
    type: null,
    title: '',
    description: '',
    subject: '',
    tags: [],
    links: [],
    visibility: 'school',
    authorDisplay: 'pseudonym',
    reviewerId: null,
    ...values,
  },
  version: null,
  status: null,
  files: [],
  hasCover: false,
  signature: { pseudonym: 'qadam-1a2b', name: 'Аружан С.', young: false },
  young: false,
  author: null,
  team: null,
  withOthers: false,
  hackathon: null,
  handInAt: null,
  reviewers: [{ id: TEACHER, name: 'Елена П.', meta: 'Химия' }],
  usedBytes: 0,
  round: 1,
  feedback: null,
  final: false,
  ...over,
})
const COMPLETE = { type: 'research', title: 'Вода в Есиле', description: LONG, subject: 'chemistry' } as const
/** It could be sent as it is */
export const draftWork = ({ values, ...over }: Over = {}): WorkForm =>
  newWork({
    status: 'draft',
    version: VERSION,
    ...over,
    values: { id: WORK, ...COMPLETE, links: [GITHUB], ...values },
  })
/** What the row holds, as the server hands it over when somebody else has changed it meanwhile */
export const rowOf = (form: WorkForm, changed: Partial<DraftValues> = {}): DraftValues => ({
  ...(pickFields(form.values, DRAFT_FIELDS) as DraftValues),
  ...changed,
})

export const file = (id: string): EditableFile => ({
  id,
  position: 1,
  name: `${id}.pdf`,
  kind: 'pdf',
  sizeBytes: 5,
  sizeLabel: '5 Б',
  thumbUrl: null,
})

/** For `vi.mock('@/lib/supabase/client')`: whoever has the page open is still signed in (while-signed-in.ts). */
export const signedInClient = () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: ME } } }, error: null }) },
  }),
})

/** Files have tests of their own (file-manager.test.tsx): here only what a page hears about them, and what it asks. */
export const files = {
  say: (() => {}) as (change: Partial<FilesChange>) => void,
  link: (() => {}) as (links: WorkLink[]) => void,
  typed: null as WorkLink | null,
  wrong: null as string | null,
  failed: false,
  reset() {
    Object.assign(files, { typed: null, wrong: null, failed: false })
  },
}
export const hear = (change: Partial<FilesChange>) => act(async () => files.say(change))
type ManagerProps = {
  id: string
  files: EditableFile[]
  links: WorkLink[]
  onLinksChange: (links: WorkLink[]) => void
  onChange: (state: FilesChange) => void
  error?: string
  ref: Ref<FileManagerHandle>
}
export function FileManager({ id, files: saved, links, onLinksChange, onChange, error, ref }: ManagerProps) {
  useEffect(() => {
    files.say = (change) => onChange({ files: saved, hasCover: false, usedBytes: 0, busy: false, ...change })
    files.link = onLinksChange
  })
  useImperativeHandle(ref, () => ({
    takeLink: () => {
      if (files.wrong) return null
      if (!files.typed) return links
      const all = [...links, files.typed]
      files.typed = null
      onLinksChange(all)
      return all
    },
    wrongLink: () => files.wrong,
    failed: () => files.failed,
  }))
  return (
    <div data-testid="files">
      <button type="button" id={id} data-invalid={error ? true : undefined}>
        {links.map(({ label }) => label).join()}
      </button>
      <input id={`${id}-link`} />
      {error}
    </div>
  )
}
