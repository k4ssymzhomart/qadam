import { FileRow, type FileRowKind } from '@/components/ui/file-row'
import type { WorkLink, WorkLinkKind } from '@/features/works/types'

const KIND: Record<WorkLinkKind, FileRowKind> = { video: 'video', repo: 'repo', other: 'link' }

type LinkRowProps = { link: WorkLink; onRemove?: () => void; tone?: 'mist' | 'white'; testId?: string }

/** A link of a work: its domain and, below, the rest of the address. It opens in a new tab. */
export function LinkRow({ link: { url, label, kind }, testId = 'link-row', ...rest }: LinkRowProps) {
  return (
    <FileRow {...rest} kind={KIND[kind]} name={label} meta={pathOf(url)} url={url} data-testid={testId} data-id={url} />
  )
}

/** «/watch?v=…», readable also in Cyrillic and without characters that turn the line around */
function pathOf(address: string): string | undefined {
  const { pathname, search } = new URL(address)
  const path = pathname + search
  if (path === '/') return undefined
  try {
    return decodeURI(path).replace(/[\p{Cc}\p{Cf}]/gu, '')
  } catch {
    return path
  }
}
