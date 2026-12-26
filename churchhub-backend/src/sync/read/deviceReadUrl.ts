import { churchPrefix } from '../churchPrefix'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { readSignature } from './readSignature'

/**
 * Where a caller reads the church from. The church PC: the bucket, under
 * the church's path secret. Any other device: this service, at an address
 * of its own (routes/deviceRead.ts), which answers with what its user may
 * read now and stops when the device is revoked. `base`: publicBaseUrl.
 */
export async function deviceReadUrl(
  store: SyncStore,
  state: ChurchState,
  reader: { deviceId: string; isServer: boolean },
  base: string
): Promise<string> {
  if (reader.isServer) return store.bucket.publicUrl(churchPrefix(state.id, state.pathSecret))
  const signature = await readSignature(store.secret, state.id, reader.deviceId)
  return `${base}/sync/read/${state.id}/${reader.deviceId}/${signature}`
}
