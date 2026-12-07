import { type Context, Hono } from 'hono'
import { handleSyncError } from '../sync/handleSyncError'
import { memberChurches } from '../sync/members/memberChurches'
import { openMemberDevice } from '../sync/members/openMemberDevice'
import { ticketFromHeader, verifyOwnerTicket } from '../sync/owner/ownerTicket'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

type MemberContext = Context<{ Bindings: Bindings }>

/**
 * A church's users on the web app: signed in with Google (the same sign-in
 * and ticket as the owner's, `Authorization: Bearer cho_…`), they list the
 * churches where their email is a user's and open one in this browser.
 */
const members = new Hono<{ Bindings: Bindings }>()
members.onError(handleSyncError)

async function signedIn(c: MemberContext) {
  if (c.env.PUBLIC_RATE_LIMITER) {
    const { success } = await c.env.PUBLIC_RATE_LIMITER.limit({
      key: `member:${clientIp(c)}`,
    })
    if (!success) throw new SyncError(429, 'rate_limited', 'Too many requests')
  }
  const store = createSyncStore(c.env)
  const account = await verifyOwnerTicket(
    ticketFromHeader(c.req.header('Authorization')),
    store.secret
  )
  return { store, account }
}

/** GET /sync/member/churches: the churches this account may open. */
members.get('/sync/member/churches', async (c) => {
  const { store, account } = await signedIn(c)
  return c.json({
    email: account.email,
    churches: await memberChurches(store, account),
  })
})

/** POST /sync/member/churches/:churchId/devices: this browser joins as the account's user. */
members.post('/sync/member/churches/:churchId/devices', async (c) => {
  const { store, account } = await signedIn(c)
  return c.json(
    await openMemberDevice(store, c.req.param('churchId'), account),
    201
  )
})

export default members
