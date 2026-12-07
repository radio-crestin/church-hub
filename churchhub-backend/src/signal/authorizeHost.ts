import type { Context } from 'hono'
import type { Bindings } from '../types'
import { holdsHostKey } from './holdsHostKey'
import { isHostedRoom } from './isHostedRoom'
import { readHostKey } from './readHostKey'
import { refuseOverLimit } from './refuseOverLimit'

/**
 * Null when the request may act as the room's host, else the refusal.
 *
 * A hosted room (see hostedRoomId) needs the host key its id comes from.
 * Any other room id is one the released apps make: those apps send no host
 * key, so such a room keeps working with its secret alone, as it always has;
 * its writes count against the caller's address (refuseOverLimit).
 */
export async function authorizeHost(
  c: Context<{ Bindings: Bindings }>,
  secret: string
): Promise<Response | null> {
  if (!isHostedRoom(secret)) {
    return c.req.method === 'POST' ? refuseOverLimit(c) : null
  }
  if (await holdsHostKey(secret, readHostKey(c))) return null
  c.header('WWW-Authenticate', 'Bearer')
  return c.json({ error: 'Host key required' }, 401)
}
