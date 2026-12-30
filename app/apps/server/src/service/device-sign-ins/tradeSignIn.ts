import {
  createDeviceSignIn,
  deviceSignInUserId,
  isDeviceSignIn,
  isOldSignIn,
} from './deviceSignIns'
import { signInsRenewedAt } from './renewOpenSignIns'
import { accessLinkOf } from '../access-links/accessLinkOf'
import { directCodeUserId } from '../direct-link/directCodes'
import { getUserById, getUserByToken } from '../users'

/** Who a code signs in, and the sign-in a device keeps for it. */
export interface TradedSignIn {
  userName: string
  /** Makes it, once the person confirmed. */
  keep: () => string
}

function traded(
  userId: number | null,
  from: Parameters<typeof createDeviceSignIn>[1],
): TradedSignIn | null {
  const user = userId === null ? null : getUserById(userId)
  if (!user?.isActive) return null
  return {
    userName: user.name,
    keep: () => createDeviceSignIn(user.id, from),
  }
}

/**
 * A device's own sign-in for a code or link it was opened with, on the
 * direct link's page: it ends when that code or link does. Null for one that
 * signs nobody in, and for a joined device's session, which ends on its own.
 */
export async function tradeSignIn(token: string): Promise<TradedSignIn | null> {
  const codeUserId = directCodeUserId(token)
  if (codeUserId !== null) return traded(codeUserId, {})
  const link = accessLinkOf(token)
  if (link) {
    const isOld = link.createdAt < (signInsRenewedAt() ?? 0)
    return traded(link.userId, {
      linkId: link.id,
      kind: isOld ? 'moved' : 'device',
    })
  }
  if (isDeviceSignIn(token)) return null
  if (isOldSignIn(token)) {
    return traded(deviceSignInUserId(token), { kind: 'moved' })
  }
  return traded((await getUserByToken(token))?.id ?? null, {})
}
