import { WEB_APP_API_ORIGIN } from '~/config'
import type { Tunnel } from '~/features/remote-access/tunnel/createTunnel'
import { tunnelFetch } from '~/features/remote-access/tunnel/tunnelFetch'

/** Sign-ins that go on as they are: an account's, a joined device's. */
const LASTING = /^(usr|dev|pag)_/

/**
 * A sign-in of this device's own for one that crossed the network readable
 * (an old code), or that only lasts a few minutes (a code of the direct
 * link), asked inside the encrypted connection. Null: it signs nobody in.
 */
export async function renewSignIn(
  tunnel: Tunnel,
  token: string,
): Promise<string | null> {
  const request = new Request(`${WEB_APP_API_ORIGIN}/api/auth/link-sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, confirmed: true }),
  })
  const response = await tunnelFetch(tunnel, request, null)
  if (!response.ok) return null
  const { data } = (await response.json()) as { data?: { token?: string } }
  return data?.token ?? null
}

/** Whether a sign-in has to be renewed whatever computer it is for. */
export const isShortLived = (token: string): boolean => !LASTING.test(token)
