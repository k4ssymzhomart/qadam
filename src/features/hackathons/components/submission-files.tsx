'use client'
import { FileRow } from '@/components/ui/file-row'
import { LinkRow } from '@/components/works/link-row'
import { saveFile } from '@/components/works/save-file'
import { getWorkFileUrl } from '@/features/works/actions'
import type { WorkFileItem } from '@/features/works/types'
import { useAct } from '@/lib/use-act'
import type { OrganiserTeam } from '../types'

/** What a team has handed in: a tap saves the file under its original name, a link opens in a new tab. */
export function SubmissionFiles({
  workId,
  files,
  links,
  label,
}: Pick<NonNullable<OrganiserTeam['submission']>, 'workId' | 'files' | 'links'> & { label: string }) {
  if (files.length + links.length === 0) return null
  return (
    <ul className="flex flex-col gap-2" aria-label={label}>
      {files.map((file) => (
        <Download key={file.id} workId={workId} file={file} />
      ))}
      {links.map((link) => (
        <LinkRow key={link.url} link={link} testId="organiser-link" />
      ))}
    </ul>
  )
}

function Download({ workId, file }: { workId: string; file: WorkFileItem }) {
  const [pending, act] = useAct()
  const save = () =>
    act(() => getWorkFileUrl({ workId, fileId: file.id, download: true }), { onOk: ({ url }) => saveFile(url) })
  return (
    <FileRow
      kind={file.kind}
      name={file.name}
      meta={file.sizeLabel}
      thumbUrl={file.thumbUrl}
      busy={pending}
      download
      onOpen={() => !pending && void save()}
      data-testid="organiser-download"
      data-id={file.id}
    />
  )
}
