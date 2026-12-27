// Loaded with --import into the load scripts of load-scripts.test.ts: answers the reads of an empty project whose only
// campaign is FAKE_CAMPAIGN, refuses every write, and names each request on stderr. Nothing leaves the machine.
const json = (body, init) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, ...init })

globalThis.fetch = async (input, init = {}) => {
  const { method, url } = new Request(input, init)
  const { pathname } = new URL(url)
  console.error(`REQUEST ${method} ${pathname}`)
  if (method === 'HEAD') return new Response(null, { headers: { 'content-range': '*/0' } })
  if (method === 'GET' && pathname === '/auth/v1/admin/users') return json({ users: [], aud: 'authenticated' })
  if (method === 'GET' && pathname === '/rest/v1/campaigns') return json([JSON.parse(process.env.FAKE_CAMPAIGN)])
  if (method === 'GET') return json([])
  return json({ message: 'the fake project refuses writes' }, { status: 400 })
}
