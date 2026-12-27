'use client'
import { useTranslations } from 'next-intl'
import { WorkFiles } from '@/components/works/file-preview'
import type { WorkFileItem } from '@/features/works/types'
import type { ActionResult } from '@/lib/errors'

/** `getWorkFileUrl` itself: every opening asks for its own address, which lives ten minutes (P4-S7, N9). */
export type FileUrlAction = (input: {
  workId: string
  fileId: string
  download: boolean
}) => Promise<ActionResult<{ url: string }>>

type PortfolioFilesProps = { workId: string; title: string; files: WorkFileItem[]; getFileUrl: FileUrlAction }

/** The files of one work. A refusal is only said and never refreshes the page: that would count as one more view. */
export function PortfolioFiles({ workId, title, files, getFileUrl }: PortfolioFilesProps) {
  const t = useTranslations('projects.files')
  return (
    <WorkFiles
      files={files}
      getUrl={(fileId, download) => getFileUrl({ workId, fileId, download })}
      imageAlt={(n, m) => t('imageAlt', { title, n, m })}
      testId="portfolio-file"
    />
  )
}
