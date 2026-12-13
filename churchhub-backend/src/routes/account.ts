import { type Context, Hono } from 'hono'
import { startAccountDeletion, type DeletionStart } from '../sync/account/startAccountDeletion'
import { handleSyncError } from '../sync/handleSyncError'
import { verifyMemberTicket } from '../sync/members/verifyMemberTicket'
import { ticketFromHeader } from '../sync/owner/ownerTicket'
import { readJsonBody } from '../sync/readJsonBody'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'
import { publicBaseUrl } from '../utils/publicBaseUrl'

type AccountContext = Context<{ Bindings: Bindings }>

const START_MAX_BYTES = 4 * 1024

/**
 * The signed-in person's own Church Hub account (Google's or Apple's):
 * deleting it, confirmed by signing the same account in again. Only the
 * account goes; the churches it opened or owned keep all their data.
 */
const account = new Hono<{ Bindings: Bindings }>()
account.onError(handleSyncError)

async function limit(c: AccountContext) {
  const limiter = c.env.PUBLIC_RATE_LIMITER
  if (limiter && !(await limiter.limit({ key: `member:${clientIp(c)}` })).success) {
    throw new SyncError(429, 'rate_limited', 'Too many requests')
  }
}

/**
 * POST /sync/member/account/deletion (Bearer chm_/cho_…, JSON
 * `{returnUrl, nonce}`): the provider's sign-in that confirms deleting
 * this account; its callback deletes it and comes back to `returnUrl`
 * with `#nonce=…&deleted=1`.
 */
account.post('/sync/member/account/deletion', async (c) => {
  await limit(c)
  const store = createSyncStore(c.env)
  const { account: signedIn } = await verifyMemberTicket(
    c.env,
    ticketFromHeader(c.req.header('Authorization')),
    store.secret
  )
  const start = ((await readJsonBody(c, START_MAX_BYTES)) ?? {}) as DeletionStart
  const url = await startAccountDeletion(c.env, publicBaseUrl(c.env, c.req.url), signedIn, start)
  return c.json({ url })
})

export default account
