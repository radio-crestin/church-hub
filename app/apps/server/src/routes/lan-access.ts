import { lanAccessStatus, turnOnLanAccess } from '../service/lan-access'
import type { Permission } from '../service/users/types'

/** Whoever can make a link another device opens on the church network. */
const LINK_MAKERS: Permission[] = [
  'users.edit',
  'control_room.control',
  'chat.manage',
]

/**
 * LAN access: whether this computer is reachable by phones and screens on
 * the church network. Off on a new install, so the OS asks for its local
 * network permission only when the first link is made (T-286).
 * GET  /api/network/lan-access → { on, blocked }
 * POST /api/network/lan-access → turns it on (the OS asks then) → { on, blocked }
 * Both need one of users.edit, control_room.control or chat.manage.
 */
export async function handleLanAccessRoutes(
  req: Request,
  url: URL,
  checkPermission: (permission: Permission) => Response | null,
): Promise<Response | null> {
  if (url.pathname !== '/api/network/lan-access') return null
  if (req.method !== 'GET' && req.method !== 'POST') return null

  const denials = LINK_MAKERS.map(checkPermission)
  if (denials.every((denied) => denied !== null)) return denials[0] ?? null

  const status =
    req.method === 'POST' ? await turnOnLanAccess() : await lanAccessStatus()
  return Response.json({ data: status })
}
