import type { Context } from 'hono'
import type { Bindings } from '../types'
import { holdsHostKey } from './holdsHostKey'
import { isHostedRoom } from './isHostedRoom'
import { readHostKey } from './readHostKey'

/**
 * Whether the caller may have TURN credentials for this room: only a hosted
 * room's, and only its host (by its key) or a device reaching it while the
 * host has it open. Anyone may have STUN; a relay is never handed out for a
 * room nobody hosts.
 */
export async function mayUseTurn(
  c: Context<{ Bindings: Bindings }>,
  secret: string
): Promise<boolean> {
  if (!isHostedRoom(secret)) return false
  if (await holdsHostKey(secret, readHostKey(c))) return true
  return (await c.env.SIGNALING_KV.get(`room:${secret}`)) !== null
}
