import type { Context } from 'hono'
import type { Bindings } from '../types'
import { adminDeviceCheck } from './adminDeviceCheck'
import { authenticate } from './authenticate'
import { checkInstallation } from './checkInstallation'
import { readInstallation } from './readInstallation'
import type { SyncStore } from './state/ChurchState'
import { readChurch } from './state/readChurch'

/**
 * The church in the path (or `churchId`, found by its address), read once,
 * and the device calling for it. The church server's calls are checked
 * against the installation holding its token (checkInstallation);
 * `takeover` makes the caller's the one. `read` reads the church
 * (readCachedChurch where the bucket is too slow).
 */
export async function readCaller(
  c: Context<{ Bindings: Bindings }>,
  store: SyncStore,
  {
    takeover = false,
    read = readChurch,
    churchId = c.req.param('churchId') ?? '',
  }: { takeover?: boolean; read?: typeof readChurch; churchId?: string } = {}
) {
  const found = await read(store, churchId)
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
    takeover
  )
  return { who, church }
}
