import { readAccessLinks, removeAccessLinks } from './accessLinkStore'
import { describeAccessLink } from './describeAccessLink'
import type { AccessLink, AccessLinkInfo } from './types'
import { saveInBackground } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'
import { rotateChatKey } from '../chat-keys'
import { type CloudDevice, listCloudDevices } from '../sync/cloud/cloudDevices'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getUserById } from '../users'

const logger = createLogger('access-links')

/** The church's cloud devices by id; null when the cloud can't be asked now. */
async function cloudDevicesById(
  links: AccessLink[],
): Promise<Map<string, CloudDevice> | null> {
  if (!links.some((link) => link.kind === 'cloud')) return new Map()
  try {
    const devices = await listCloudDevices()
    return new Map(devices.map((device) => [device.id, device]))
  } catch (error) {
    logger.warning(`Cloud devices not listed: ${String(error)}`)
    return null
  }
}

/**
 * The links that still work, newest first. One whose user is gone, or
 * whose cloud device was revoked elsewhere (Settings › Phones, another
 * PC's admin), is dropped; a revoked device also makes a new chat key
 * generation, as revoking it here does (deleteAccessLink).
 */
export async function listAccessLinks(): Promise<AccessLinkInfo[]> {
  const links = readAccessLinks()
  const identity = await getCloudIdentity()
  const devices = identity ? await cloudDevicesById(links) : new Map()
  const dead: string[] = []
  let deviceRevoked = false
  const listed: AccessLinkInfo[] = []
  for (const link of links) {
    const user = getUserById(link.userId)
    const device = link.deviceId ? devices?.get(link.deviceId) : undefined
    const revoked =
      link.kind === 'cloud' &&
      devices !== null &&
      (!device || device.revokedAt !== null)
    if (!user || revoked) {
      dead.push(link.id)
      deviceRevoked ||= revoked && identity !== null
      continue
    }
    const lastSeen = device?.lastSeenAt ? device.lastSeenAt * 1000 : null
    const info = describeAccessLink(link, user.name, identity, lastSeen)
    if (info) listed.push(info)
  }
  if (dead.length > 0) {
    await saveInBackground(() => {
      removeAccessLinks(dead)
      if (deviceRevoked) rotateChatKey()
    })
  }
  return listed.sort((a, b) => b.createdAt - a.createdAt)
}
