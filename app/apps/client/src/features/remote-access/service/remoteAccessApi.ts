import type { DirectLink } from '~/features/direct-link/types'
import { fetcher } from '~/utils/fetcher'

/** The computer's remote access (Settings > Phones; server /api/remote-access). */
export interface RemoteAccess {
  enabled: boolean
  /** Whether someone turned it on or off. */
  chosen: boolean
  /** The room phones look for this computer in on the relay. */
  secret: string
  relay: string
  /** The hub's page a code opens. */
  publicAppUrl: string
  /** How a device calls this computer directly, and knows it again. */
  link: DirectLink | null
}

export async function getRemoteAccess(): Promise<RemoteAccess> {
  const { data } = await fetcher<{ data: RemoteAccess }>('/api/remote-access')
  return data
}

export async function setRemoteAccessEnabled(
  enabled: boolean,
): Promise<RemoteAccess> {
  const { data } = await fetcher<{ data: RemoteAccess }>('/api/remote-access', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  })
  return data
}
