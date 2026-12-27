// Deletes the accounts whose owners asked for it more than seven days ago (US-PRIV-04). The files go first and the account
// last: as long as anything is left the person is still on the list, and the next run finishes what this one could not.
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import { logFailure, type Db } from './job'
import { listAll, removeAll, type Bucket } from './storage'

const DAY = 24 * 3_600_000
/** «Через 7 дней аккаунт удалится навсегда. До этого можно передумать.» */
const GRACE = 7 * DAY

const BUCKETS = ['work-files', 'certificates', 'avatars'] as const
type BucketName = (typeof BUCKETS)[number]
type Paths = Record<BucketName, string[]>

/** What `prepare_account_deletion` answers. Anything else stops the deletion before a file is touched. */
function readPaths(answer: unknown): Paths {
  const found = (answer ?? {}) as Record<string, unknown>
  const isPaths = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((path) => typeof path === 'string' && path !== '')
  const read = (bucket: BucketName) => {
    const paths = found[bucket]
    if (!isPaths(paths)) throw new Error(`deletion.paths: ${bucket}`)
    return paths
  }
  return { 'work-files': read('work-files'), certificates: read('certificates'), avatars: read('avatars') }
}

/** Those who asked before `before`. An administrator cannot ask (CAP-A10); who has become one since stays too. */
const due = (db: Db, before: string) =>
  db
    .from('profile_private')
    .select('user_id, profiles!profile_private_user_id_fkey!inner(role)')
    .lt('deletion_requested_at', before)
    .neq('profiles.role', 'admin')

/** False when the person has changed their mind meanwhile. */
async function deleteAccount(db: Db, id: string, before: string, bucketOf: (name: BucketName) => Bucket) {
  const { data: still, error: unread } = await due(db, before).eq('user_id', id).maybeSingle()
  if (unread) throw new Error(`deletion.check: ${unread.code}`)
  if (!still) return false

  // Revokes and scrubs the certificates and hands teams and their works over. From here only solo works are theirs.
  const { data, error } = await db.rpc('prepare_account_deletion', { p_user_id: id })
  if (error) throw new Error(`deletion.prepare: ${error.code}`)
  const paths = readPaths(data)
  const { data: works, error: noCovers } = await db
    .from('works')
    .select('id, cover_path')
    .eq('author_id', id)
    .not('cover_path', 'is', null)
  if (noCovers) throw new Error(`deletion.covers: ${noCovers.code}`)
  // The author has written this path, and the secret key asks nobody: only what lies in the folder of the work itself (P7 G10)
  const covers = works.filter((work) => work.cover_path!.startsWith(`${work.id}/`))
  paths['work-files'].push(...covers.map((work) => work.cover_path!))

  // Certificates carry the legal name. A second run gets no paths for them any more, so the whole folder goes (§0 item 9).
  for (const name of ['certificates', 'avatars'] as const)
    paths[name].push(...(await listAll(bucketOf(name), id)).map((object) => object.path))
  for (const name of BUCKETS) await removeAll(bucketOf(name), paths[name])

  const { error: kept } = await db.auth.admin.deleteUser(id)
  if (kept) throw new Error(`deletion.user: ${kept.code ?? kept.status ?? kept.name}`)
  return true
}

/** How many accounts are gone. */
export async function deleteRequestedAccounts(
  db: Db,
  now: Date,
  bucketOf: (name: BucketName) => Bucket = (name) => db.storage.from(name),
): Promise<number> {
  const before = new Date(now.getTime() - GRACE).toISOString()
  const people = await everyRow('deletion.due', (from, to) => due(db, before).order('user_id').range(from, to))
  let gone = 0
  let failed = 0
  for (const { user_id: id } of people) {
    try {
      if (await deleteAccount(db, id, before, bucketOf)) gone += 1
    } catch (error) {
      failed += 1
      logFailure('account_deletion', error)
    }
  }
  if (failed > 0) throw new Error(`deletion: ${failed} of ${people.length} left for the next run`)
  return gone
}
