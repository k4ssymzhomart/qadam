import type { WorkFileItem } from '@/features/works/types'

/** What the preview can show. The office files are only saved: their viewers on the web would get a link to them (N9). */
export const opensHere = ({ kind }: Pick<WorkFileItem, 'kind'>) => kind === 'pdf' || kind === 'image'
