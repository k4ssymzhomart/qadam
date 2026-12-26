// «Свой тег» in the builder and the editor. Pure.
import { WORK_TAG_MAX, WORK_TAGS_MAX } from '@/config/limits'
import { tidyTags } from './schemas'

export type AddedTags = { ok: true; tags: string[] } | { ok: false; key: string }

/** Several at once: «вода, есиль» and «#вода #есиль». A space alone belongs to the tag: «умный город». */
export function addWorkTags(tags: readonly string[], typed: string): AddedTags {
  const added = tidyTags(typed.split(/[,;#\n]/))
  const all = tidyTags([...tags, ...added])
  if (added.length > 0 && all.length === tags.length) return { ok: false, key: 'projects.builder.tagDuplicate' }
  if (all.length > WORK_TAGS_MAX || all.some((tag) => tag.length > WORK_TAG_MAX))
    return { ok: false, key: 'projects.builder.errTags' }
  return { ok: true, tags: all }
}
