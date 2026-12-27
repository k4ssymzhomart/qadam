// scripts/launch/cleanup-load.ts — removes what seed-load.ts has made (P6 §5.10). Run it after every load test.
//   pnpm exec tsx --env-file=.env.local scripts/launch/cleanup-load.ts                       every load-* person and campaign
//   pnpm exec tsx --env-file=.env.local scripts/launch/cleanup-load.ts --campaign=launch     only the smoke in that campaign
//   … on a hosted project with --target=staging|prod --confirm-ref=<project ref>
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { confirm, done, fail, hundreds, inTens, loadPeople, openRun, OUT, recount, say } from './load-db'

const { run, admin } = openRun('cleanup-load')

/** Where load people hold a coupon or a grant: campaign → people. */
async function holdings(people: string[]) {
  const held = new Map<string, Set<string>>()
  for (const some of hundreds(people)) {
    const coupons = await admin.from('coupons').select('campaign_id, user_id').in('user_id', some)
    const grants = await admin.from('coordinator_grants').select('campaign_id, user_id').in('user_id', some)
    for (const { campaign_id, user_id } of [...done('coupons', coupons).data, ...done('grants', grants).data])
      if (campaign_id) held.set(campaign_id, (held.get(campaign_id) ?? new Set()).add(user_id))
  }
  return held
}

const deletePeople = (ids: string[]) =>
  inTens(ids, async (id) => {
    const answer = await admin.auth.admin.deleteUser(id)
    if (answer.error?.code !== 'user_not_found') done('account', answer)
  })

/** The smoke inside a real campaign: its load people and their traces go, the campaign stays and is counted again. */
async function cleanCampaign(slug: string, held: Map<string, Set<string>>) {
  const { data: campaign } = done('campaign', await admin.from('campaigns').select('id').eq('slug', slug).maybeSingle())
  if (!campaign) fail(`campaign ${slug} not found`)
  const people = [...(held.get(campaign.id) ?? [])]
  await confirm(run, `deletes ${people.length} load people of campaign ${slug} with their coupons, grants and scans`)

  let scans = 0 // first, because without the person a scan only loses its scanned_by
  for (const some of hundreds(people)) {
    const mine = admin.from('coupon_scans').delete({ count: 'exact' }).eq('campaign_id', campaign.id)
    scans += done('scans', await mine.in('scanned_by', some)).count ?? 0
  }
  await deletePeople(people)
  const { issued, redeemed } = await recount(admin, campaign.id)
  say(`deleted ${people.length} people and ${scans} scans. ${slug} now has ${issued} issued, ${redeemed} redeemed`)
}

async function cleanAll(people: string[], held: Map<string, Set<string>>) {
  const { data: campaigns } = done('campaigns', await admin.from('campaigns').select('id').like('slug', 'load-%'))
  const own = campaigns.map((c) => c.id)
  const elsewhere = [...held.keys()].filter((id) => !own.includes(id))
  if (elsewhere.length) {
    const { data } = done('campaigns', await admin.from('campaigns').select('slug').in('id', elsewhere))
    const slugs = data.map((c) => c.slug).join(', ')
    fail(`load people still hold coupons or grants in ${slugs}: run it with --campaign=<slug> first`)
  }
  await confirm(run, `deletes ${people.length} people load-*@example.com and ${own.length} campaigns load-*`)

  done('campaigns', await admin.from('campaigns').delete().in('id', own))
  await deletePeople(people)
  say(`deleted ${people.length} people and ${own.length} campaigns`)
}

async function main() {
  const people = await loadPeople(admin)
  const held = await holdings(people)
  await (run.campaign ? cleanCampaign(run.campaign, held) : cleanAll(people, held))
  // Tokens and passwords of people who no longer exist
  if (existsSync(`${OUT}/meta.json`) && JSON.parse(readFileSync(`${OUT}/meta.json`, 'utf8')).url === run.url)
    rmSync(OUT, { recursive: true })
}

main().catch((e) => fail(`${e instanceof Error ? e.message : e}\nRun it again, it goes on where it stopped`))
