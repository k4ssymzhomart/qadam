import type { ReactNode } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { isArtName } from '@/config/art'

type PersonRowProps = {
  id: string
  /** Legal name: only staff of the school and the admin ever see these rows */
  name: string
  preset: string | null
  meta: string
  /** Tags and pills under the name */
  tags?: ReactNode
  /** `sm` buttons: under the text on phones (without the indent where large text leaves no room), on the right from 768 px */
  actions?: ReactNode
  'data-testid'?: string
}

/** One person with their own buttons; `ListRow` allows a single target per row, a decision needs two. */
export function PersonRow({ id, name, preset, meta, tags, actions, ...rest }: PersonRowProps) {
  return (
    <li
      data-id={id}
      className="@container flex flex-wrap items-center gap-x-3.5 gap-y-3 border-b border-line py-3.5 last:border-b-0"
      {...rest}
    >
      <Avatar name={name} preset={isArtName(preset) ? preset : undefined} size={40} decorative />
      <div className="flex min-w-0 flex-[1_1_12rem] flex-col items-start gap-1 wrap-anywhere">
        <p className="text-body">{name}</p>
        <p className="text-small text-muted">{meta}</p>
        {tags && <div className="flex flex-wrap gap-1.5 pt-0.5">{tags}</div>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:@min-[14rem]:pl-13.5">{actions}</div>
      )}
    </li>
  )
}
