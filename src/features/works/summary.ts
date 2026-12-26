// The line under a title on the cards and in the search (P4 §5.5). Nobody fills it in: it is how the description begins.
import { WORK_SUMMARY_MAX } from '@/config/limits'
import { tidyLine } from './text'

/** One line of at most 280 characters; a longer text is cut between two words and ends with «…». */
export function deriveSummary(description: string | null): string {
  const line = tidyLine(description ?? '')
  if (line.length <= WORK_SUMMARY_MAX) return line
  const room = WORK_SUMMARY_MAX - 1 // for the «…»
  const space = line.lastIndexOf(' ', room)
  // A word as long as half the summary is cut itself, but never an emoji in the middle.
  const cut = space > room / 2 ? line.slice(0, space) : line.slice(0, room).replace(/[\uD800-\uDBFF]$/, '')
  return `${cut.replace(/[\s.,:;!?–—-]+$/, '')}…`
}
