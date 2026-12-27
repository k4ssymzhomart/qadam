// Loaded with --import into scripts/purge-certificate-cache.ts: a project whose bucket `certificates` and rows lie in memory
// (FAKE_FILES, FAKE_ROWS). It names each request on stderr, refuses the one in FAKE_FAULT, and nothing leaves the machine.
const files = new Set(JSON.parse(process.env.FAKE_FILES))
let rows = Number(process.env.FAKE_ROWS)
const json = (body, init) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, ...init })

/** What the Storage API says about one level: a folder has no id. */
function list({ prefix, limit, offset }) {
  const start = prefix ? `${prefix}/` : ''
  const names = new Map()
  for (const path of files) {
    if (!path.startsWith(start)) continue
    const [name, ...inside] = path.slice(start.length).split('/')
    names.set(name, inside.length > 0)
  }
  const all = [...names].sort(([a], [b]) => (a < b ? -1 : 1))
  return all
    .slice(offset, offset + limit)
    .map(([name, folder]) => ({ name, id: folder ? null : `id of ${name}`, created_at: null }))
}

globalThis.fetch = async (input, init = {}) => {
  const request = new Request(input, init)
  const { pathname } = new URL(request.url)
  const name = `${request.method} ${pathname}`
  console.error(`REQUEST ${name}`)
  if (name === process.env.FAKE_FAULT) return json({ message: 'a fault', code: '57014' }, { status: 500 })
  if (name === 'POST /storage/v1/object/list/certificates') return json(list(await request.json()))
  if (name === 'DELETE /storage/v1/object/certificates') {
    const { prefixes } = await request.json()
    return json(prefixes.filter((path) => files.delete(path)).map((path) => ({ name: path })))
  }
  const counted = { headers: { 'content-range': `*/${rows}` } }
  if (name === 'HEAD /rest/v1/certificates') return new Response(null, counted)
  if (name === 'PATCH /rest/v1/certificates') {
    console.error(`LEFT ${files.size} files, body ${await request.text()}, filter ${new URL(request.url).search}`)
    rows = 0
    return new Response(null, { status: 204, ...counted })
  }
  return json({ message: 'nobody may ask this' }, { status: 400 })
}
