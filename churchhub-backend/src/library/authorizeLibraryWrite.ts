import type { Context } from 'hono'
import { authenticate } from '../sync/authenticate'
import { readBearerToken } from '../sync/readBearerToken'
import { adminDeviceCheck } from '../sync/adminDeviceCheck'
import { checkInstallation } from '../sync/checkInstallation'
import { readInstallation } from '../sync/readInstallation'
import { requirePermission } from '../sync/requirePermission'
import type { SyncStore } from '../sync/state/ChurchState'
import { readChurch } from '../sync/state/readChurch'
import type { Bindings } from '../types'
import { churchOfSource } from './churchOfSource'
import { claimLibrary, isOwnedLibraryId, readLibraryOwner } from './libraryOwner'
import { requireManagedWriter } from './requireManagedWriter'

/** Sharing a church's songs is a change to them: the app's songs.edit. */
export const SHARE_PERMISSION = 'songs.edit'

/**
 * Who may write a library: a church's own, that church's PC or a device
 * whose user has songs.edit. A current share (`lib_…`) belongs to the
 * church recorded for it, or, on its first write, to the church the caller
 * names (`X-Church-Hub-Church`) and proves with its token; a released
 * app's share (`<churchId>-…`) to the church its id starts with. Any other
 * (the ones Church Hub manages: the curated library, Resurse Creștine…),
 * a curator or the build that publishes them.
 */
export async function authorizeLibraryWrite(
  c: Context<{ Bindings: Bindings }>,
  store: SyncStore,
  sourceId: string
): Promise<void> {
  const owned = isOwnedLibraryId(sourceId)
  const owner = owned ? await readLibraryOwner(store, sourceId) : null
  const churchId = owned
    ? (owner ?? c.req.header('X-Church-Hub-Church') ?? '')
    : churchOfSource(sourceId)
  if (churchId === null) {
    await requireManagedWriter(c, store)
    return
  }
  readBearerToken(c.req.header('Authorization'))
  const found = await readChurch(store, churchId)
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
  requirePermission(church.state, who, SHARE_PERMISSION)
  if (owned && owner === null) await claimLibrary(store, sourceId, churchId)
}
