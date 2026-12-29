import dns from 'node:dns/promises'

const LOOKUP_WITHIN_MS = 3_000
/** The e2e servers reach no network: there only TEST_NAMES lead anywhere. */
const IS_TEST = process.env.CHURCH_HUB_TEST_WEB_PAGES === 'true'
/** To this computer; the last one every second time it is asked (DNS rebinding). */
const TEST_NAMES: Record<string, string[]> = {
  'here.test': ['127.0.0.1'],
  'here-mapped.test': ['::ffff:127.0.0.1'],
  'moves.test': ['192.0.2.1', '127.0.0.1'],
}

function lookUpInTests(host: string): string[] {
  const answers = TEST_NAMES[host]
  const answer = answers?.shift()
  if (!answer) return []
  answers?.push(answer)
  return [answer]
}

/** The addresses a URL's hostname leads to now; none when it says nothing in time. */
export async function addressesOf(hostname: string): Promise<string[]> {
  const host = hostname.replace(/^\[|\]$/g, '')
  if (IS_TEST) return lookUpInTests(host)
  const lookup = dns
    .lookup(host, { all: true })
    .then((found) => found.map(({ address }) => address))
    .catch(() => [])
  const timeout = Bun.sleep(LOOKUP_WITHIN_MS).then(() => [])
  return Promise.race([lookup, timeout])
}
