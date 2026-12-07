import { type Context, Hono } from 'hono'
import { parseProfileInput } from '../churchProfile/parseProfileInput'
import { readPublicChurch } from '../churchProfile/publicChurch'
import { setChurchProfile } from '../churchProfile/setChurchProfile'
import { handleSyncError } from '../sync/handleSyncError'
import { ticketFromHeader, verifyOwnerTicket } from '../sync/owner/ownerTicket'
import { readJsonBody } from '../sync/readJsonBody'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

type ProfileContext = Context<{ Bindings: Bindings }>

/**
 * Who a church is and its public page: the owner names it (name, city,
 * country) and gets its slug; anyone reads the page by that slug.
 */
const churchProfile = new Hono<{ Bindings: Bindings }>()
churchProfile.onError(handleSyncError)

/** 429 past the per-IP budget of public reads. */
async function limitPublicReads(c: ProfileContext): Promise<void> {
  if (!c.env.PUBLIC_RATE_LIMITER) return
  const { success } = await c.env.PUBLIC_RATE_LIMITER.limit({
    key: `public:${clientIp(c)}`,
  })
  if (!success) throw new SyncError(429, 'rate_limited', 'Too many requests')
}

/** PUT /sync/owner/churches/:churchId/profile: the owner names the church. */
churchProfile.put('/sync/owner/churches/:churchId/profile', async (c) => {
  const store = createSyncStore(c.env)
  const owner = await verifyOwnerTicket(
    ticketFromHeader(c.req.header('Authorization')),
    store.secret
  )
  const input = parseProfileInput(await readJsonBody(c))
  return c.json(
    await setChurchProfile(store, c.req.param('churchId'), owner, input)
  )
})

/**
 * GET /sync/public/churches/:slug: the church's public page. Cached a
 * minute at most, so a change (or a page taken down) shows within one.
 */
churchProfile.get('/sync/public/churches/:slug', async (c) => {
  await limitPublicReads(c)
  const page = await readPublicChurch(createSyncStore(c.env), c.req.param('slug'))
  c.header('Cache-Control', 'public, max-age=60')
  return c.json(page)
})

export default churchProfile
