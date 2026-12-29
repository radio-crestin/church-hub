import { isLocalhost } from '../middleware/auth'
import { createDeviceSignIn } from '../service/device-sign-ins'
import {
  createLoginPairing,
  getUserById,
  verifyLogin,
  verifyLoginPairing,
} from '../service/users'
import {
  loginRetryAfter,
  recordLoginFailure,
} from '../service/users/loginFailureLimiter'
import { getRequestPeer } from '../utils/request-peer'
import {
  broadcastLoginPairingClosed,
  broadcastLoginPairingRequest,
} from '../websocket/login-pairing'

export interface LoginBody {
  userId: number
  password?: string
  pairingId?: string
  code?: string
  /**
   * The device keeps its sign-in itself, no cookie reaching the server from
   * it: `page` on the direct link's open page, `app` anywhere the page is
   * known to be Church Hub's own (the hub, the phone app).
   */
  keep?: 'page' | 'app'
}

/** The sign-in a device keeps after a password; undefined: it asked for none. */
export function tokenToKeep(
  keep: unknown,
  userToken: string,
  userId: number,
): string | undefined {
  if (keep === 'page') return createDeviceSignIn(userId)
  return keep === 'app' ? userToken : undefined
}

export type LoginOutcome =
  | { kind: 'ok'; token: string }
  | { kind: 'pairing_required'; pairingId: string; expiresAt: number }
  | { kind: 'refused' }
  /** Too many wrong passwords or codes from elsewhere: wait this long. */
  | { kind: 'throttled'; retryAfter: number }

/**
 * Decides a POST /api/auth/login:
 * - an account with a password needs it, from anywhere;
 * - a passwordless account signs in freely on this machine; from the LAN it
 *   needs the pairing code shown in the desktop app. Its first attempt (no
 *   `pairingId`) opens a pairing, the next one sends the code back.
 * From elsewhere, an account that got too many wrong passwords or codes
 * waits (loginFailureLimiter): the tunnel puts sign-in within reach of
 * anyone who has the room id.
 */
export async function authenticateLogin(
  req: Request,
  body: LoginBody,
): Promise<LoginOutcome> {
  const local = isLocalhost(req)
  if (!local) {
    const retryAfter = loginRetryAfter(body.userId)
    if (retryAfter > 0) return { kind: 'throttled', retryAfter }
  }

  let paired = false
  if (body.pairingId && body.code) {
    const { ok, closed } = verifyLoginPairing(
      body.pairingId,
      body.userId,
      body.code,
    )
    if (closed) broadcastLoginPairingClosed(closed.id)
    paired = ok
  }

  const result = await verifyLogin(body.userId, body.password, local || paired)
  if (result) return { kind: 'ok', token: result.token }

  const user = getUserById(body.userId)
  if (local || body.pairingId || !user?.isActive || user.hasPassword) {
    if (!local) recordLoginFailure(body.userId)
    return { kind: 'refused' }
  }
  const pairing = createLoginPairing(
    user.id,
    user.name,
    (getRequestPeer(req) ?? 'unknown').replace(/^::ffff:/, ''),
  )
  if (!pairing) return { kind: 'refused' }
  broadcastLoginPairingRequest(pairing)
  return {
    kind: 'pairing_required',
    pairingId: pairing.id,
    expiresAt: pairing.expiresAt,
  }
}
