'use client'

import { useState, type ReactNode } from 'react'
import { FileDrop } from '@/components/ui/file-drop'
import { FileRow } from '@/components/ui/file-row'
import { IconButton } from '@/components/ui/icon-button'
import { Menu } from '@/components/ui/menu'
import { WorkFiles } from '@/components/works/file-preview'
import { LinkRow } from '@/components/works/link-row'
import { FileManager } from '@/features/works/components/file-manager'
import { FILE_ACCEPT } from '@/features/works/files'
import type { WorkFileItem, WorkLink } from '@/features/works/types'
import type { ActionResult } from '@/lib/errors'
import { GallerySection } from './gallery-section'

// /dev/ui · the files of a work (docs/02 §5.5.15, §5.5.16, §5.7.18, P4-S2). Sample copy is hard-coded here only (dev, 404
// in production). The manager has no draft behind it, so a file that is picked here ends in «Не загрузилось».

const LONG = 'Большой отчёт о качестве питьевой воды в школах Сарыаркинского района за 2026 год (1).pdf'
const picture = (sky: string, text = '') =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 400 300"><rect width="400" height="300" fill="${sky}"/><circle cx="310" cy="70" r="34" fill="#ffd76a"/><path d="M0 210l90-70 80 60 90-90 140 100v90H0z" fill="#2f6b3a"/><text x="24" y="270" font-size="28" fill="#fff">${text}</text></svg>`,
  )}`
const THUMB = picture('#9ecbff')

const none = () => {}
const more = (
  <Menu
    label="Действия: файл"
    items={[
      { key: 'rename', label: 'Переименовать', onSelect: none },
      { key: 'delete', label: 'Удалить файл', onSelect: none },
    ]}
    trigger={<IconButton glyph="more" label="Действия: файл" />}
  />
)

function Sampler({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-small-strong text-muted">{name}</p>
      {children}
    </div>
  )
}
const GRID = 'grid gap-x-6 gap-y-6 md:grid-cols-2'

const FILES: WorkFileItem[] = [
  { id: 'pdf', position: 1, name: 'Файл 1 · PDF', kind: 'pdf', sizeLabel: '2,4 МБ', thumbUrl: null },
  { id: 'one', position: 2, name: 'Озеро утром.jpg', kind: 'image', sizeLabel: '0,4 МБ', thumbUrl: THUMB },
  { id: 'two', position: 3, name: 'Озеро вечером.jpg', kind: 'image', sizeLabel: '0,4 МБ', thumbUrl: null },
  { id: 'gone', position: 4, name: 'Ссылка не открывается.jpg', kind: 'image', sizeLabel: '0,4 МБ', thumbUrl: null },
  { id: 'xlsx', position: 5, name: 'Таблица измерений.xlsx', kind: 'xlsx', sizeLabel: '18 кБ', thumbUrl: null },
]
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 595]/Contents 4 0 R/Resources<</Font<</F<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj
4 0 obj<</Length 42>>stream
BT /F 36 Tf 60 480 Td (Page 1 of 1) Tj ET
endstream endobj
trailer<</Root 1 0 R>>`
const PICTURES: Record<string, string> = { one: picture('#9ecbff', '1'), two: picture('#f2a65a', '2') }

/**
 * Instead of a signed link of Storage. There is nothing to save here, so a download leads nowhere. Safari shows this PDF
 * only in a new tab: a blob takes over the `frame-ancestors` of our page, a file from Storage does not.
 */
async function getUrl(id: string, download: boolean): Promise<ActionResult<{ url: string }>> {
  await new Promise((resolve) => setTimeout(resolve, 600))
  if (id === 'gone') return { ok: false, error: { key: 'errors.generic' } }
  if (download) return { ok: true, data: { url: '#sample' } }
  return {
    ok: true,
    data: { url: PICTURES[id] ?? URL.createObjectURL(new Blob([PDF], { type: 'application/pdf' })) },
  }
}

const LINKS: WorkLink[] = [
  { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', label: 'youtube.com', kind: 'video' },
  { url: 'https://github.com/star-9/school-timetable-bot', label: 'github.com', kind: 'repo' },
  { url: 'https://su-sapasy.example.kz/есеп/2026', label: 'su-sapasy.example.kz', kind: 'other' },
]

function Manager({ readOnly = false }: { readOnly?: boolean }) {
  const [links, setLinks] = useState(LINKS.slice(0, readOnly ? 3 : 1))
  return (
    <FileManager
      viewerId=""
      workId={null}
      ensureWork={async () => null}
      files={readOnly ? FILES.slice(0, 2).map((file) => ({ ...file, sizeBytes: 2_400_000 })) : []}
      hasCover={false}
      usedBytes={0}
      links={links}
      onLinksChange={setLinks}
      readOnly={readOnly}
    />
  )
}

export function FilesSection() {
  return (
    <>
      <GallerySection id="file-drop" title="FileDrop">
        <div className={GRID}>
          <Sampler name="по умолчанию, с «Добавить ссылку»">
            <FileDrop accept={FILE_ACCEPT} maxSizeMb={20} onFiles={none} onAddLink={none} />
          </Sampler>
          <Sampler name="ошибка поля">
            <FileDrop accept={FILE_ACCEPT} maxSizeMb={20} onFiles={none} error="Добавь хотя бы один файл или ссылку." />
          </Sampler>
          <Sampler name="файлы не подошли">
            <FileDrop
              accept={FILE_ACCEPT}
              maxSizeMb={20}
              onFiles={none}
              refused={[
                {
                  key: '1',
                  name: 'Видео с защиты проекта в актовом зале нашей школы.mov',
                  text: 'Этот файл не подойдёт: формат MOV не поддерживается. Добавь видео ссылкой.',
                },
                {
                  key: '2',
                  name: 'IMG_0412.heic',
                  text: 'Этот файл не подойдёт: фото в формате HEIC — сохрани его как JPG',
                },
                { key: '3', text: 'В работе уже 20 файлов — это максимум.' },
              ]}
            />
          </Sampler>
        </div>
      </GallerySection>

      <GallerySection id="file-row" title="FileRow · LinkRow">
        <div className={GRID}>
          <Sampler name="в очереди · загружается · готовим фото · ошибка">
            <ul className="flex flex-col gap-2">
              <FileRow kind="pdf" name="Отчёт.pdf" meta="2,4 МБ" state="queued" onRemove={none} />
              <FileRow
                kind="pptx"
                name={LONG}
                state="uploading"
                progress={42}
                note="Большой файл — загрузка займёт время"
                onRemove={none}
              />
              <FileRow kind="image" name="IMG_0412.jpg" state="uploading" note="Готовим фото…" onRemove={none} />
              <FileRow kind="docx" name="План.docx" state="error" onRetry={none} onRemove={none} />
              <FileRow
                kind="xlsx"
                name="Таблица измерений за весь учебный год.xlsx"
                state="error"
                error="Твои файлы заняли 100 МБ — это предел. Удали лишние или добавь ссылку."
                onRetry={none}
                onRemove={none}
              />
            </ul>
          </Sampler>
          <Sampler name="готово: меню, обложка, занято, скачать">
            <ul className="flex flex-col gap-2">
              <FileRow kind="pdf" name={LONG} meta="8 МБ" onOpen={none} menu={more} />
              <FileRow
                kind="image"
                name="IMG_0412.jpg"
                meta="0,4 МБ"
                thumbUrl={THUMB}
                tag="Обложка"
                onOpen={none}
                menu={more}
              />
              <FileRow kind="image" name="Без миниатюры.jpg" meta="0,4 МБ" busy onOpen={none} menu={more} />
              <FileRow kind="docx" name="Мектепішілік әлеуметтік жоба.docx" meta="18 кБ" onOpen={none} download />
              <FileRow kind="pdf" name="Только имя.pdf" />
            </ul>
          </Sampler>
          <Sampler name="LinkRow: видео, репозиторий, другое">
            <ul className="flex flex-col gap-2">
              {LINKS.map((link) => (
                <LinkRow key={link.url} link={link} onRemove={none} />
              ))}
            </ul>
          </Sampler>
          <Sampler name="tone=white на mist">
            <ul className="flex flex-col gap-2 rounded-card bg-mist p-4">
              <FileRow tone="white" kind="pdf" name="Отчёт.pdf" meta="2,4 МБ" onOpen={none} />
              <LinkRow tone="white" link={LINKS[1]!} />
            </ul>
          </Sampler>
        </div>
      </GallerySection>

      <GallerySection id="work-files" title="WorkFiles · FilePreview">
        <WorkFiles
          files={FILES}
          getUrl={getUrl}
          imageAlt={(n, m) => `Изображение к работе «Качество воды», ${n} из ${m}`}
          testId="gallery-work-file"
          className="max-w-column"
        />
      </GallerySection>

      <GallerySection id="file-manager" title="FileManager">
        <div className={GRID}>
          <Sampler name="правка (черновика нет: файл остановится с ошибкой)">
            <Manager />
          </Sampler>
          <Sampler name="readOnly">
            <Manager readOnly />
          </Sampler>
        </div>
      </GallerySection>
    </>
  )
}
