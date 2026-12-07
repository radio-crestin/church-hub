import { type Context, Hono } from 'hono'
import { parseProfileInput } from '../churchProfile/parseProfileInput'
import { readChurchLibrary } from '../churchProfile/readChurchLibrary'
import { parsePublicContent } from '../churchProfile/parsePublicContent'
import { requireOwnSources } from '../churchProfile/requireOwnSources'
import {
  readPublicChurch,
  writePublicContent,
} from '../churchProfile/publicChurch'
import { searchPublicChurches } from '../churchProfile/searchPublicChurches'
import { setChurchProfile } from '../churchProfile/setChurchProfile'
import { authenticate } from '../sync/authenticate'
import { adminDeviceCheck } from '../sync/adminDeviceCheck'
import { checkInstallation } from '../sync/checkInstallation'
import { handleSyncError } from '../sync/handleSyncError'
import { ticketFromHeader, verifyOwnerTicket } from '../sync/owner/ownerTicket'
import { readInstallation } from '../sync/readInstallation'
import { readJsonBody } from '../sync/readJsonBody'
import { requirePermission } from '../sync/requirePermission'
import { createSyncStore } from '../sync/state/createSyncStore'
import { readChurch } from '../sync/state/readChurch'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

type ProfileContext = Context<{ Bindings: Bindings }>

/**
 * Choosing what anyone may see is choosing a user's permissions (the
 * church's "Public" user): the church PC, or a device whose user may.
 */
const PUBLISH_PERMISSION = 'users.edit'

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
 * PUT /sync/churches/:churchId/public-page: what the church's page shows
 * (its own song libraries, its programs). An empty body takes it all down.
 */
churchProfile.put('/sync/churches/:churchId/public-page', async (c) => {
  const store = createSyncStore(c.env)
  const found = await readChurch(store, c.req.param('churchId'))
  const who = await authenticate(
    store,
    found,
    c.req.header('Authorization'),
    adminDeviceCheck(c.env)
  )
  // authenticate refuses an unknown church, so it was found.
  const church = await checkInstallation(
    store,
    found as NonNullable<typeof found>,
    who,
    readInstallation((name) => c.req.header(name)),
    false
  )
  requirePermission(church.state, who, PUBLISH_PERMISSION)
  const content = parsePublicContent(await readJsonBody(c))
  await requireOwnSources(store, church.state.id, content.sources)
  const page = await writePublicContent(store, church.state.id, content)
  return c.json({ slug: page.slug, updatedAt: page.updatedAt })
})

/**
 * GET /sync/public/churches?query: named churches whose page address holds
 * every word of the query, for someone looking for theirs to join; only
 * what their pages show. Rate limited like the pages.
 */
churchProfile.get('/sync/public/churches', async (c) => {
  await limitPublicReads(c)
  const query = (c.req.query('query') ?? '').slice(0, 100)
  c.header('Cache-Control', 'no-store')
  return c.json({ churches: await searchPublicChurches(createSyncStore(c.env), query) })
})

/**
 * GET /sync/public/churches/:slug: the church's public page. Never
 * cached, so a change (or a page taken down) shows on the next read.
 */
churchProfile.get('/sync/public/churches/:slug', async (c) => {
  await limitPublicReads(c)
  const page = await readPublicChurch(createSyncStore(c.env), c.req.param('slug'))
  c.header('Cache-Control', 'no-store')
  return c.json(page)
})

/**
 * GET /sync/public/churches/:slug/libraries/:sourceId: one of the church's
 * shared libraries, for its page under the church's. Never cached.
 */
churchProfile.get(
  '/sync/public/churches/:slug/libraries/:sourceId',
  async (c) => {
    await limitPublicReads(c)
    const library = await readChurchLibrary(
      createSyncStore(c.env),
      c.req.param('slug'),
      c.req.param('sourceId')
    )
    c.header('Cache-Control', 'no-store')
    return c.json(library)
  }
)

export default churchProfile
