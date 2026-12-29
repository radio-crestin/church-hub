import { WEB_APP_API_ORIGIN } from '~/config'
import type { Tunnel } from '~/features/remote-access/tunnel/createTunnel'
import { tunnelFetch } from '~/features/remote-access/tunnel/tunnelFetch'
import { toDirectLink } from './directLinkParams'
import type { DirectLink } from '../types'

/** What the computer says to a device signed in inside the encrypted connection. */
export interface LinkNow {
  /** How to call it directly from now on; null from one of before the direct link. */
  link: DirectLink | null
  /** The device's sign-in is from before the network was encrypted (renewSignIn). */
  renew: boolean
}

/** Asks the computer how to call it directly: its network addresses change. */
export async function readLinkNow(
  tunnel: Tunnel,
  userToken: string,
): Promise<LinkNow> {
  const request = new Request(`${WEB_APP_API_ORIGIN}/api/direct-link`)
  const response = await tunnelFetch(tunnel, request, userToken)
  if (!response.ok) return { link: null, renew: false }
  const { data } = (await response.json()) as {
    data?: { link?: unknown; renew?: boolean }
  }
  return { link: toDirectLink(data?.link), renew: data?.renew === true }
}
