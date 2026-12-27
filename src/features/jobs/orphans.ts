// Files that nobody refers to: an upload cut off half way, a cover that was replaced, the works of a deleted account
// (docs/03 §9.5, P7 §0 item 14). A mistake here deletes a student's work, so whatever is in doubt stays.
import 'server-only'
import type { Db } from './job'
import { listAll, removeAll, type Bucket, type StoredObject } from './storage'

const DAY = 24 * 3_600_000

/**
 * What may go: neither a file nor the cover of a work, and older than a day, because the row of an upload is written after its
 * object. An object without a readable date stays.
 */
export function selectOrphans(
  objects: readonly StoredObject[],
  { files, covers }: { files: readonly string[]; covers: readonly (string | null)[] },
  now: Date,
): string[] {
  const kept = new Set([...files, ...covers])
  return objects
    .filter(({ path, createdAt }) => !kept.has(path) && now.getTime() - Date.parse(createdAt ?? '') > DAY)
    .map(({ path }) => path)
}

const FIRST = '00000000-0000-0000-0000-000000000000'
/**
 * Every row, by the last id and not by position: a row that is deleted between two pages would move another one out of
 * sight, and its file would go. Read until nothing comes, whatever the server returns at most.
 */
async function everyRowById<T extends { id: string }>(
  scope: string,
  after: (id: string) => PromiseLike<{ data: T[] | null; error: { code: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await after(rows.at(-1)?.id ?? FIRST)
    if (error) throw new Error(`${scope}: ${error.code}`)
    if (data!.length === 0) return rows
    rows.push(...data!)
  }
}

export async function removeOrphans(db: Db, now: Date, bucket: Bucket = db.storage.from('work-files')) {
  // The objects first: a row that is written meanwhile is then among those read after them.
  const objects = await listAll(bucket)
  const [files, works] = await Promise.all([
    everyRowById('orphans.files', (id) => db.from('work_files').select('id, storage_path').gt('id', id).order('id')),
    everyRowById('orphans.covers', (id) =>
      db.from('works').select('id, cover_path').not('cover_path', 'is', null).gt('id', id).order('id'),
    ),
  ])
  // Not one row beside a bucket with files: a database that is just being restored. Nothing goes then.
  if (files.length === 0) return 0
  const kept = { files: files.map((file) => file.storage_path), covers: works.map((work) => work.cover_path) }
  return removeAll(bucket, selectOrphans(objects, kept, now))
}
