import { getCloudIdentity } from './cloudIdentityStore'
import { serviceError, syncServiceRequest } from './syncServiceRequest'

/** This server's own device on the sync service. */
export interface ThisCloudDevice {
  churchId: string
  deviceId: string
  /** The church PC's server device; false in a browser, which is a device of its own. */
  isServer: boolean
  /** A Church Hub super admin opened it (on the web app). */
  isAdmin: boolean
  /** Unix seconds its token expires (an admin's); null: never. */
  expiresAt: number | null
}

/**
 * The device this server syncs as, as the service sees it: the church
 * PC's, or, in a browser, that browser's, a Church Hub admin's lasting
 * until its expiry. An older service doesn't say admin or expiry.
 */
export async function getThisCloudDevice(): Promise<ThisCloudDevice> {
  const identity = await getCloudIdentity()
  if (!identity) throw new Error('not_connected')
  const response = await syncServiceRequest<{
    deviceId: string
    isServer: boolean
    isAdmin?: boolean
    expiresAt?: number | null
  }>({ serviceUrl: identity.serviceUrl, identity }, 'GET', '/device')
  if (response.status !== 200) throw serviceError(response)
  const { deviceId, isServer, isAdmin, expiresAt } = response.body
  return {
    churchId: identity.churchId,
    deviceId,
    isServer,
    isAdmin: isAdmin ?? false,
    expiresAt: expiresAt ?? null,
  }
}
