import { broadcastCloudAccountChanged } from '../websocket'

/** What answers a sign-in, from the browser it went through: a GET. */
const SIGN_IN_RETURNS = [
  '/api/sync/cloud/owner/callback',
  '/api/backup/cloud/callback',
]
/** Signs in to or out of Church Hub Cloud, or connects the church to it. */
const CHANGES = [
  '/api/sync/cloud',
  '/api/sync/cloud/sign-out',
  '/api/sync/cloud/keep',
  '/api/backup/cloud/sign-out',
]
/** What the owner does with the church: recover, transfer, accept, sign out. */
const OWNER_CHANGES = '/api/sync/cloud/owner/'

/**
 * After a request that may have changed who is signed in to Church Hub
 * Cloud here, or whether the church is on it: every open window, on any
 * device, reads it again at once (an invitation's form left open). One that
 * was refused changed nothing and wakes nobody.
 */
export function tellCloudAccountChange(
  req: Request,
  url: URL,
  response: Response,
): void {
  if (response.status >= 400) return
  const { pathname } = url
  const changes =
    req.method === 'GET'
      ? SIGN_IN_RETURNS.includes(pathname)
      : CHANGES.includes(pathname) || pathname.startsWith(OWNER_CHANGES)
  if (changes) broadcastCloudAccountChanged()
}
