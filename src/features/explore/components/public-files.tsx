'use client'
import { useTranslations } from 'next-intl'
import { useOpenFile, WorkFiles } from '@/components/works/file-preview'
import { Button } from '@/components/ui/button'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { getPublicWorkFileUrl } from '@/features/works/actions'
import type { PublicWork } from '@/features/works/types'

type Work = Pick<PublicWork, 'id' | 'title' | 'files' | 'links'>

/** A link to a file is asked for with the tap: it is signed for the visitor and works for a few minutes. */
function useFiles({ id, title, files }: Pick<Work, 'id' | 'title' | 'files'>) {
  const t = useTranslations('projects.files')
  return {
    files,
    getUrl: (fileId: string, download: boolean) => getPublicWorkFileUrl({ workId: id, fileId, download }),
    imageAlt: (n: number, m: number) => t('imageAlt', { title, n, m }),
  }
}

/** The files of a public work, named as the database gives them. */
export function PublicFiles({ work }: { work: Pick<Work, 'id' | 'title' | 'files'> }) {
  return <WorkFiles {...useFiles(work)} testId="public-work-file" />
}

/** «Открыть работу»: its first file, or its first link when there are only links (a video, a repository). */
export function OpenWork({ work }: { work: Work }) {
  const t = useTranslations('projects.files')
  const tUi = useTranslations('ui')
  const { open, isOpening, preview } = useOpenFile(useFiles(work))
  const [file] = work.files
  const [link] = work.links
  if (file)
    return (
      <>
        <Button block loading={isOpening(file.id)} onClick={open(file)} data-testid="public-work-open">
          {t('openMain')}
        </Button>
        {preview}
      </>
    )
  if (!link) return null
  return (
    <Button
      block
      href={link.url}
      prefetch={false}
      target="_blank"
      rel="noopener noreferrer nofollow ugc" // a student wrote this address
      iconRight="external"
      data-testid="public-work-open"
    >
      {t('openMain')} <VisuallyHidden>{tUi('newTab')}</VisuallyHidden>
    </Button>
  )
}
