import { Hono } from 'hono'
import { churchOfAddress } from '../churchProfile/churchOfAddress'
import { ensureChurchAddress } from '../churchProfile/ensureChurchAddress'
import { dropScreenLink } from '../screenLinks/dropScreenLink'
import { findScreenLink } from '../screenLinks/findScreenLink'
import { keepScreenLink } from '../screenLinks/keepScreenLink'
import { parseScreenLink } from '../screenLinks/parseScreenLink'
import { handleSyncError } from '../sync/handleSyncError'
import { readJsonBody } from '../sync/readJsonBody'
import { requirePermission } from '../sync/requirePermission'
import { createSyncStore } from '../sync/state/createSyncStore'
import { readChurch } from '../sync/state/readChurch'
import { syncCaller } from '../sync/syncCaller'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { limitPublicReads } from '../utils/limitPublicReads'

/** Making and revoking screen links is controlling the screens. */
const CONTROL_PERMISSION = 'control_room.control'

/**
 * Screen links (T-214) as short links: the church PC (or a phone running
 * the church's server) keeps where a link's device reaches its screen, by
 * the hash of the link's token; the device, holding only the church's
 * address and the token (`/<slug>/screen/<id>#g=…`), asks for it.
 */
const screenLinks = new Hono<{ Bindings: Bindings }>()
screenLinks.onError(handleSyncError)

/**
 * PUT /sync/churches/:churchId/screen-links/:tokenHash: keeps a link the
 * caller made (its screen, relay, rooms, expiry); answers the church's
 * address the link opens.
 */
screenLinks.put('/sync/churches/:churchId/screen-links/:tokenHash', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, CONTROL_PERMISSION)
  const link = parseScreenLink(c.req.param('tokenHash'), await readJsonBody(c))
  const named = await ensureChurchAddress(store, church)
  await keepScreenLink(store, named.church, link)
  return c.json({ slug: named.slug })
})

/** DELETE /sync/churches/:churchId/screen-links/:tokenHash: a revoked link. */
screenLinks.delete('/sync/churches/:churchId/screen-links/:tokenHash', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, CONTROL_PERMISSION)
  return c.json({ removed: await dropScreenLink(store, church, c.req.param('tokenHash')) })
})

/**
 * GET /sync/churches/by-slug/:slug/screen-link (`Authorization: Bearer
 * scr_…`): where the link's screen is reached. An unknown address, token,
 * or a revoked or expired link are refused alike (401).
 */
screenLinks.get('/sync/churches/by-slug/:slug/screen-link', async (c) => {
  await limitPublicReads(c)
  const refused = new SyncError(401, 'unauthorized', 'No such screen link')
  const token = c.req.header('Authorization')?.match(/^Bearer\s+(scr_\S+)$/)?.[1]
  if (!token) throw refused
  const store = createSyncStore(c.env)
  const churchId = await churchOfAddress(store, c.req.param('slug'))
  const church = churchId ? await readChurch(store, churchId) : null
  const link = church ? await findScreenLink(church.state, token) : null
  if (!link) throw refused
  const { screenId, relayUrl, room, pcRoom, expiresAt } = link
  return c.json({ screenId, relayUrl, room, pcRoom, expiresAt })
})

export default screenLinks
