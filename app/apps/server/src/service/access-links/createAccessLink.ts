import { randomBytes, randomUUID } from 'node:crypto'

import { addAccessLink } from './accessLinkStore'
import { ACCESS_LINK_PREFIX } from './constants'
import { describeAccessLink } from './describeAccessLink'
import { hashAccessToken } from './hashAccessToken'
import type { AccessLink, AccessLinkInfo, AccessLinkKind } from './types'
import { saveInBackground } from '../../db/writeTurns'
import { turnOnLanAccess } from '../lan-access'
import { addCloudDevice } from '../sync/cloud/cloudDevices'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getUserById } from '../users'

export interface CreateAccessLinkInput {
  userId: number
  name: string
  kind: AccessLinkKind
}

/** The token a link carries: a cloud device's, or a network one of its own. */
async function mintToken(input: CreateAccessLinkInput, userName: string) {
  if (input.kind === 'network') {
    await turnOnLanAccess()
    return {
      token: `${ACCESS_LINK_PREFIX}${randomBytes(32).toString('base64url')}`,
    }
  }
  const device = await addCloudDevice({
    userId: input.userId,
    name: input.name || userName,
  })
  return { token: device.token, deviceId: device.deviceId }
}

/**
 * A new link that signs whoever opens it in as the user. Throws
 * `unknown_user` for no such active user, and `not_connected` for a cloud
 * link while the church isn't on Church Hub Cloud.
 */
export async function createAccessLink(
  input: CreateAccessLinkInput,
): Promise<AccessLinkInfo> {
  const user = getUserById(input.userId)
  if (!user?.isActive) throw new Error('unknown_user')
  const minted = await mintToken(input, user.name)
  const link: AccessLink = {
    id: randomUUID(),
    kind: input.kind,
    userId: input.userId,
    name: input.name,
    createdAt: Date.now(),
    tokenHash: hashAccessToken(minted.token),
    ...minted,
  }
  await saveInBackground(() => addAccessLink(link))
  const described = describeAccessLink(
    link,
    user.name,
    await getCloudIdentity(),
  )
  if (!described) throw new Error('not_connected')
  return described
}
