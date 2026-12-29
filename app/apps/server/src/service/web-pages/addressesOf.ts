import dns from 'node:dns/promises'

const LOOKUP_WITHIN_MS = 3_000

/**
 * The e2e servers reach no network: there these names lead to this computer,
 * the last one every second time it is asked (DNS rebinding).
 */
const TEST_NAMES: Record<string, string[]> =
  process.env.CHURCH_HUB_TEST_WEB_PAGES === 'true'
    ? {
        'here.test': ['127.0.0.1'],
        'here-mapped.test': ['::ffff:127.0.0.1'],
        'moves.test': ['192.0.2.1', '127.0.0.1'],
      }
    : {}

async function lookUp(host: string): Promise<string[]> {
  const answers = TEST_NAMES[host]
  const answer = answers?.shift()
  if (answer) {
    answers?.push(answer)
    return [answer]
  }
  const found = await dns.lookup(host, { all: true })
  return found.map(({ address }) => address)
}

/** The addresses a URL's hostname leads to now; none when it says nothing in time. */
export async function addressesOf(hostname: string): Promise<string[]> {
  const lookup = lookUp(hostname.replace(/^\[|\]$/g, '')).catch(() => [])
  const timeout = Bun.sleep(LOOKUP_WITHIN_MS).then(() => [])
  return Promise.race([lookup, timeout])
}
