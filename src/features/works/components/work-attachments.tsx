'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { WorkFiles } from '@/components/works/file-preview'
import { LinkRow } from '@/components/works/link-row'
import { getWorkFileUrl } from '../actions'
import type { WorkPage } from '../types'

/** The files and the links of a work. Every opening asks for its own address, which lives ten minutes (P4-S7, N9). */
export function WorkAttachments({
  work: { id, title, files, links },
}: {
  work: Pick<WorkPage, 'id' | 'title' | 'files' | 'links'>
}) {
  const t = useTranslations('projects.files')
  const router = useRouter()
  const getUrl = async (fileId: string, download: boolean) => {
    const result = await getWorkFileUrl({ workId: id, fileId, download })
    // Perhaps the file or the work is gone since the page was read
    if (!result.ok) router.refresh()
    return result
  }
  return (
    <div className="flex flex-col gap-2">
      {files.length > 0 && (
        <WorkFiles
          files={files}
          getUrl={getUrl}
          imageAlt={(n, m) => t('imageAlt', { title, n, m })}
          testId="work-file-row"
        />
      )}
      {links.length > 0 && (
        <ul className="flex flex-col gap-2">
          {links.map((link) => (
            <LinkRow key={link.url} link={link} testId="work-link" />
          ))}
        </ul>
      )}
    </div>
  )
}
