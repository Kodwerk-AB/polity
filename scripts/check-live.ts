import { readFileSync } from 'node:fs'
import { lagsBehind } from '../src/publish/live'

/**
 * Fail unless the live site serves the dataset in this checkout, or a newer one.
 *
 *   tsx scripts/check-live.ts [minutes to wait]
 *
 * A deploy reports success a little before the CDN serves it, so this polls
 * rather than looking once. The query string is there because Pages sends
 * `max-age=600` and a cached copy would read as a lag.
 */
const SITE = process.env.SITE_URL ?? 'https://kodwerk-ab.github.io/polity'
const minutes = Number(process.argv[2] ?? 0)
const deadline = Date.now() + minutes * 60_000

const committed = (JSON.parse(readFileSync('data/polity.json', 'utf8')) as { generated_at: string })
  .generated_at

/** One build writes all of these, so all of them must be current. */
const FILES = ['v1/polity.json', 'v1/index.json', 'v2/polity.json', 'v2/index.json']

const liveDate = async (file: string): Promise<string | undefined> => {
  const response = await fetch(`${SITE}/${file}?check=${Date.now()}`, {
    signal: AbortSignal.timeout(30_000),
  }).catch(() => undefined)
  if (!response?.ok) return undefined
  const body = (await response.json().catch(() => undefined)) as
    | { generated_at?: string }
    | undefined
  return body?.generated_at
}

for (;;) {
  const live = await Promise.all(FILES.map(liveDate))
  const behind = FILES.filter((_, index) => lagsBehind(live[index], committed))
  if (!behind.length) {
    console.log(`live is current: ${live[0]} (committed ${committed})`)
    break
  }
  if (Date.now() >= deadline) {
    for (const [index, file] of FILES.entries()) {
      console.error(`::error::${file} is at ${live[index] ?? 'unreadable'}, committed is ${committed}`)
    }
    process.exit(1)
  }
  await new Promise(resolve => setTimeout(resolve, 15_000))
}
