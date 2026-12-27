'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { SectionHeader } from '@/components/ui/section-header'
import { Tag } from '@/components/ui/tag'
import { TEXT_LINK } from '@/components/ui/text-link'
import { FilePreview, WorkFiles } from '@/components/works/file-preview'
import { LinkRow } from '@/components/works/link-row'
import { getWorkFileUrl } from '@/features/works/actions'
import { cn } from '@/lib/cn'
import { useDesktop } from '@/lib/use-desktop'
import type { ReviewWork } from '../types'

type ReviewMaterialsProps = {
  work: Pick<ReviewWork, 'id' | 'title' | 'files' | 'links' | 'description' | 'tags'>
  /** Something is filled in: the page is not read again, because it could answer that the work is gone */
  dirty: boolean
  className?: string
}

/** What there is to judge: the files, the links and the words about the work. From 1200 px the file stands open here. */
export function ReviewMaterials({ work, dirty, className }: ReviewMaterialsProps) {
  const t = useTranslations('teacher.review')
  const tFiles = useTranslations('projects.files')
  const router = useRouter()
  const desktop = useDesktop()
  const { id, title, files, links, description, tags } = work
  const shown = {
    files,
    // Every opening asks for its own address, which lives ten minutes (N9)
    getUrl: async (fileId: string, download: boolean) => {
      const result = await getWorkFileUrl({ workId: id, fileId, download })
      if (!result.ok && !dirty) router.refresh()
      return result
    },
    imageAlt: (n: number, m: number) => tFiles('imageAlt', { title, n, m }),
    testId: 'review-file',
  }
  return (
    <div
      role="group"
      aria-label={tFiles('list')}
      // From 1200 px it scrolls beside the decision, also with the arrow keys
      tabIndex={desktop ? 0 : undefined}
      className={cn('flex flex-col gap-8', className)}
      data-testid="review-materials"
    >
      {(files.length > 0 || links.length > 0) && (
        <section className="flex flex-col gap-2">
          <SectionHeader title={links.length > 0 ? tFiles('list') : t('files')} className="mt-0 mb-1 lg:hidden" />
          {!desktop && files.length > 0 && <WorkFiles {...shown} className="lg:hidden" />}
          {/* So high that the words under it are seen to be there */}
          <FilePreview
            variant="inline"
            {...shown}
            className="h-[calc(100dvh-var(--header-h)-8.5rem)] min-h-100 lg:mb-2"
          />
          {links.length > 0 && (
            <ul className="flex flex-col gap-2">
              {links.map((link) => (
                <LinkRow key={link.url} link={link} testId="review-link" />
              ))}
            </ul>
          )}
        </section>
      )}
      <section>
        <SectionHeader title={t('about')} className="mt-0" />
        <About text={description} />
        {tags.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {tags.map((tag) => (
              <li key={tag} className="max-w-full">
                <Tag tone="quiet" label={tag} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

/** Five lines on a phone, and all of it after «Ещё»; beside the file there is room for the whole text. */
function About({ text }: { text: string }) {
  const t = useTranslations('teacher.review')
  const tUi = useTranslations('ui')
  const desktop = useDesktop()
  const words = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  useEffect(() => {
    const el = words.current
    if (!el || open || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setCut(el.scrollHeight > el.clientHeight + 1))
    watch.observe(el)
    return () => watch.disconnect()
  }, [open, text])
  return (
    <>
      <p
        ref={words}
        className={cn('text-body whitespace-pre-line wrap-anywhere', !open && 'line-clamp-5 lg:line-clamp-none')}
        data-testid="review-about"
      >
        {/* An empty line would be one of the five */}
        {open || desktop ? text : text.replace(/\n\s*\n/g, '\n')}
      </p>
      {(cut || open) && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn(TEXT_LINK, 'min-w-11 text-violet', open && 'lg:hidden')}
          data-testid="review-about-more"
        >
          {open ? t('lessText') : tUi('more')}
        </button>
      )}
    </>
  )
}
