import { jwtVerify } from 'jose'
import { appleKeys } from './appleKeys'
import type { AppleSettings } from './appleSettings'

/** What Apple tells about an account, from its server-to-server notification. */
export interface AppleEvent {
  type: string
  sub: string
}

/**
 * The event of a Sign in with Apple notification (`{"payload": "<JWT>"}`):
 * signed by Apple (its JWKS), issued by Apple for this app (its bundle id)
 * or this Services ID, its `events` claim naming the event and the
 * account. Null when any of it fails.
 */
export async function readAppleNotification(
  settings: AppleSettings,
  payload: unknown
): Promise<AppleEvent | null> {
  if (typeof payload !== 'string') return null
  try {
    const { payload: claims } = await jwtVerify(payload, appleKeys(settings.keysUrl), {
      issuer: 'https://appleid.apple.com',
      audience: [settings.servicesId, ...(settings.bundleId ? [settings.bundleId] : [])],
      algorithms: ['RS256'],
    })
    const events = typeof claims.events === 'string' ? JSON.parse(claims.events) : claims.events
    const { type, sub } = (events ?? {}) as Record<string, unknown>
    if (typeof type !== 'string' || typeof sub !== 'string' || !sub) return null
    return { type, sub }
  } catch {
    return null
  }
}
