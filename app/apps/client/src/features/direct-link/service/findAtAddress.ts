import { phoneFetch } from '~/utils/phoneFetch'
import { toDirectLink } from './directLinkParams'
import type { DirectLink } from '../types'

/**
 * What answers at a computer's address on this network, asked by the phone
 * app with no sign-in: `open`, a Church Hub from before the network was
 * encrypted, which takes requests as they are; how to call one that has to
 * be called encrypted; or null, nothing there.
 */
export async function findAtAddress(
  apiUrl: string,
  withinMs: number,
): Promise<'open' | DirectLink | null> {
  const signal = AbortSignal.timeout(withinMs)
  try {
    const ping = await phoneFetch(`${apiUrl}/ping`, { signal })
    if (ping.ok) return 'open'
    const door = await phoneFetch(`${apiUrl}/api/direct-link`, { signal })
    if (!door.ok) return null
    const { data } = (await door.json()) as { data?: { link?: unknown } }
    return toDirectLink(data?.link)
  } catch {
    return null
  }
}
