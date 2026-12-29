import { parseRemotePairing } from '~/features/remote-access/service/remotePairing'
import { directLinkParams, readDirectLink } from './directLinkParams'
import type { ComputerWays } from '../types'

/** The hub's page that connects a browser to a church computer by its code. */
export const PAIR_PATH = '/pair'

/** What a code says: how to reach the computer, and who it signs in. */
export interface PairingCode extends ComputerWays {
  token: string
}

/**
 * The code another device scans (Settings › Phones): the hub's page, which
 * any phone opens encrypted, with all it needs in the fragment, which no
 * browser sends: the account's token, the ways to the computer and its
 * certificate. `chatKeys` adds the church's chat keys (`ck`).
 */
export function buildPairingUrl(
  publicAppUrl: string,
  { token, link, relay }: PairingCode,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams({
    t: token,
    ...(relay && { remote: relay.room, relay: relay.relay }),
    ...(link && directLinkParams(link)),
    ...extra,
  })
  return `${publicAppUrl.replace(/\/+$/, '')}${PAIR_PATH}#${params}`
}

/** The code in a `/pair` address, or null for any other, or one cut short. */
export function parsePairingUrl(
  address: string,
  base: string = import.meta.env.BASE_URL,
): PairingCode | null {
  let url: URL
  try {
    url = new URL(address, 'https://hub.invalid')
  } catch {
    return null
  }
  const path = url.pathname.replace(/\/+$/, '')
  if (
    path !== PAIR_PATH &&
    path !== `${base.replace(/\/+$/, '')}${PAIR_PATH}`
  ) {
    return null
  }
  const params = new URLSearchParams(url.hash.slice(1))
  const token = params.get('t')
  const link = readDirectLink(params)
  const relay = parseRemotePairing(url.hash)
  // Without the certificate, whoever answers would be taken for the computer.
  if (!token || !link) return null
  return { token, link, relay }
}
