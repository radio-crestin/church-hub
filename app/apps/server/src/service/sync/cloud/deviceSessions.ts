import { identifyCloudDevice } from './identifyCloudDevice'
import { OFFLINE_GRACE_MS } from './offlineGrace'
import { forgetVerifiedDevice, type VerifiedDevice } from './verifiedDevices'
import { saveInBackground } from '../../../db/writeTurns'
import { log } from '../../../utils/fileLogger'
import { toErrorMessage } from '../../../utils/toErrorMessage'
import { rotateChatKey } from '../../chat-keys/rotateChatKey'

const logger = {
  info: (msg: string, data?: unknown) => log('auth', 'info', msg, data),
  warn: (msg: string, data?: unknown) => log('auth', 'warn', msg, data),
}

/** A session asks the sync service again, at most this often. */
const RECHECK_MS = 30_000
/** Marks a session token, so other tokens skip the lookup. */
const PREFIX = 'dev_'

interface DeviceSession {
  deviceId: string
  userId: number
  /** Kept in memory only, to ask the service whether it still stands. */
  deviceToken: string
  checkedAt: number
  check?: Promise<number | null>
}

/** By their session token (in memory only). */
const sessions = new Map<string, DeviceSession>()

/**
 * Opens a session for a joined phone signed in with its device token
 * (T-174): its own token, never the user's, so revoking the device ends
 * it. It counts as checked when the service last confirmed the device
 * (earlier than now when it opened through an outage). Sessions live in
 * memory: after a restart the phone signs in again.
 */
export function openDeviceSession(
  { deviceId, userId, verifiedAt }: VerifiedDevice,
  deviceToken: string,
): string {
  const token = `${PREFIX}${crypto.randomUUID()}${crypto.randomUUID()}`
  sessions.set(token, { deviceId, userId, deviceToken, checkedAt: verifiedAt })
  return token
}

/**
 * Asks the service whether the device still stands; its user, or null. A
 * device revoked elsewhere (another PC, the service) loses every session
 * here, and the chat key gets a new generation it never receives, as
 * revoking it from this PC does.
 */
async function recheck(key: string, session: DeviceSession) {
  try {
    const owner = await identifyCloudDevice(session.deviceToken)
    if (!owner || owner.deviceId !== session.deviceId) {
      const wasOpen = sessions.has(key)
      closeDeviceSessions(session.deviceId)
      forgetVerifiedDevice({ deviceToken: session.deviceToken })
      if (wasOpen) await saveInBackground(rotateChatKey)
      logger.info('Device session ended: the device was revoked', {
        deviceId: session.deviceId,
      })
      return null
    }
    session.checkedAt = Date.now()
    return session.userId
  } catch (error) {
    // Not logged each time: the sync cycles report an outage, once.
    const stale = Date.now() - session.checkedAt > OFFLINE_GRACE_MS
    if (stale) {
      sessions.delete(key)
      logger.warn('Device session ended: not checked for too long', {
        deviceId: session.deviceId,
        error: toErrorMessage(error),
      })
    }
    return stale ? null : session.userId
  } finally {
    session.check = undefined
  }
}

/**
 * The user behind a device session token, or null when it isn't one or its
 * device was revoked. The sync service is asked again every 30 s in the
 * background: a request never waits on it, so a slow or hanging service
 * doesn't slow the phone down.
 */
export async function deviceSessionUserId(
  token: string,
): Promise<number | null> {
  if (!token.startsWith(PREFIX)) return null
  const session = sessions.get(token)
  if (!session) return null
  if (Date.now() - session.checkedAt >= RECHECK_MS) {
    session.check ??= recheck(token, session)
  }
  return session.userId
}

/** Ends a revoked device's sessions at once (revoked from this PC). */
export function closeDeviceSessions(deviceId: string) {
  forgetVerifiedDevice({ deviceId })
  for (const [key, session] of sessions) {
    if (session.deviceId === deviceId) sessions.delete(key)
  }
}
