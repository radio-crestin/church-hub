import { type CloudIdentity, updateCloudIdentity } from './cloudIdentityStore'
import { getInstallation } from './getInstallation'
import { syncServiceRequest } from './syncServiceRequest'
import { createLogger } from '../../../utils/logger'
import { getRemoteAccessSettings } from '../../remote-access/remoteAccessSettings'
import { getSignalingBaseUrl } from '../../signaling/signalingBaseUrl'

const logger = createLogger('cloud-sync')

/** What this process last told the service, so an unchanged room is not sent again. */
let published: string | null = null

/**
 * Tells the sync service where this PC answers over WebRTC (its remote
 * access room and relay; null when off), so the church's devices read it
 * on every start instead of from the join link they opened: a short link
 * carries no room. The service answers with the church's address, kept for
 * the links this PC makes (churchAddress). The church PC only; a
 * browser running the church's server is a device, with no room of its
 * own to tell.
 */
export async function publishPcRoom(identity: CloudIdentity): Promise<void> {
  if (!getInstallation()) return
  const { enabled, secret } = getRemoteAccessSettings()
  const body = enabled
    ? { room: secret, relayUrl: getSignalingBaseUrl() }
    : { room: null }
  const said = JSON.stringify([identity.churchId, identity.deviceId, body])
  if (said === published) return
  const response = await syncServiceRequest<{ slug?: unknown }>(
    { serviceUrl: identity.serviceUrl, identity },
    'PUT',
    '/pc-room',
    body,
  )
  const { slug } = response.body
  if (response.status === 200 && typeof slug === 'string' && slug) {
    await updateCloudIdentity({ churchAddress: slug })
  }
  // 404: an older service, which reads rooms from join links only.
  if (response.status === 200 || response.status === 404) published = said
  else
    logger.warning(`The PC's room was not published (HTTP ${response.status})`)
}
