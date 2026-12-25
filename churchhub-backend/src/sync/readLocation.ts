import type { Context } from 'hono'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'
import { deviceReadUrl } from './read/deviceReadUrl'
import type { ChurchState, SyncStore } from './state/ChurchState'
import type { SyncCaller } from './types'

/**
 * Where the caller reads the church from now, after a write or a rotation.
 * Only the church PC is told the path secret: any other device reads at an
 * address of its own, what its user may (deviceReadUrl).
 */
export async function readLocation(
  c: Context<{ Bindings: Bindings }>,
  store: SyncStore,
  state: ChurchState,
  who: Pick<SyncCaller, 'deviceId' | 'isServer'>
) {
  return {
    ...(who.isServer && { pathSecret: state.pathSecret }),
    readUrl: await deviceReadUrl(store, state, who, publicBaseUrl(c.env, c.req.url)),
  }
}
