import type { Context } from 'hono'
import type { Bindings } from '../types'
import { adminDeviceCheck } from './adminDeviceCheck'
import { authenticate } from './authenticate'
import { checkInstallation } from './checkInstallation'
import { noteDeviceSeen } from './noteDeviceSeen'
import { readInstallation } from './readInstallation'
import type { SyncStore } from './state/ChurchState'
import { readChurch } from './state/readChurch'

/**
 * The church in the path, read once, and the device calling for it. The
 * church server's calls are checked against the installation holding its
 * token (checkInstallation); `takeover` makes the caller's the one. `read`
 * reads the church (readCachedChurch where the bucket is too slow). A
 * phone's or browser's call is noted as when it was last seen, on the
 * bucket's reads only: the live routes' cached ones stay free of writes.
 */
export async function readCaller(
  c: Context<{ Bindings: Bindings }>,
  store: SyncStore,
  { takeover = false, read = readChurch }: { takeover?: boolean; read?: typeof readChurch } = {}
) {
  const found = await read(store, c.req.param('churchId') ?? '')
  const who = await authenticate(
    store,
    found,
    c.req.header('Authorization'),
    adminDeviceCheck(c.env)
  )
  // authenticate refuses an unknown church, so it was found.
  const installed = await checkInstallation(
    store,
    found as NonNullable<typeof found>,
    who,
    readInstallation((name) => c.req.header(name)),
    takeover
  )
  const church = read === readChurch ? await noteDeviceSeen(store, installed, who) : installed
  return { who, church }
}
