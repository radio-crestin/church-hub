import type { HealthSnapshot } from '~/features/startup/healthSnapshot'
import type { Tunnel } from '../tunnel/createTunnel'
import { tunnelFetch } from '../tunnel/tunnelFetch'

const ANSWERS_MS = 5000

/** Fails while the computer's server still starts: it answers no page yet. */
export async function requireReady(
  tunnel: Tunnel,
  apiUrl: string,
): Promise<void> {
  const signal = AbortSignal.timeout(ANSWERS_MS)
  const request = new Request(new URL('/health', apiUrl), { signal })
  const response = await tunnelFetch(tunnel, request, null)
  const health = (await response.json()) as HealthSnapshot
  if (!health.ready) throw new Error('The church computer is still starting')
}
