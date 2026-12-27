// Walking through a bucket and emptying it, for the jobs that delete. Always through the Storage API: a row of
// storage.objects that goes with SQL leaves its file behind (docs/03 §9.5).
import 'server-only'
import type { Db } from './job'

/** What the jobs need of a bucket; a test brings its own. */
export type Bucket = Pick<ReturnType<Db['storage']['from']>, 'list' | 'remove'>
export type StoredObject = { path: string; createdAt: string | null }

/** The API gives and takes a hundred names by default, so no limit of the server cuts an answer short unseen. */
const PAGE = 100
const FOLDERS_AT_ONCE = 8

/** Every object below a folder. The API lists one level at a time and gives a folder no id. */
export async function listAll(bucket: Bucket, folder = ''): Promise<StoredObject[]> {
  const files: StoredObject[] = []
  const folders: string[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(folder, {
      limit: PAGE,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    })
    if (error) throw new Error(`storage.list: ${error.name}`) // its message may hold a path
    for (const { id, name, created_at } of data) {
      const path = folder ? `${folder}/${name}` : name
      if (id === null) folders.push(path)
      else files.push({ path, createdAt: created_at })
    }
    if (data.length < PAGE) break
  }
  for (let i = 0; i < folders.length; i += FOLDERS_AT_ONCE) {
    const inside = await Promise.all(folders.slice(i, i + FOLDERS_AT_ONCE).map((path) => listAll(bucket, path)))
    files.push(...inside.flat())
  }
  return files
}

/** How many went. A path without an object is no error, so an interrupted run can be repeated. */
export async function removeAll(bucket: Bucket, paths: readonly string[]): Promise<number> {
  const all = [...new Set(paths)]
  let removed = 0
  for (let i = 0; i < all.length; i += PAGE) {
    const { data, error } = await bucket.remove(all.slice(i, i + PAGE))
    if (error) throw new Error(`storage.remove: ${error.name}`)
    removed += data.length
  }
  return removed
}
