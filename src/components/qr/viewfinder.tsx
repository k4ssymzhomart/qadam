import { cn } from '@/lib/cn'

const CORNERS = ['top-0 left-0', 'top-0 right-0 rotate-90', 'right-0 bottom-0 rotate-180', 'bottom-0 left-0 -rotate-90']

/** The four corner brackets of a viewfinder, 28 long and 4 thick, in the colour of the text around them. */
export function Brackets() {
  return CORNERS.map((corner) => (
    <svg key={corner} width={30} height={30} viewBox="0 0 30 30" className={cn('absolute', corner)}>
      <path
        d="M2 28V2h26"
        fill="none"
        stroke="currentColor"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ))
}
