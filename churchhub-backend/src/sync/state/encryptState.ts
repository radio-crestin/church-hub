import type { ChurchState } from './ChurchState'
import { sealJson } from './sealJson'

/** What the church states are sealed for (stateCipherKey's default). */
export const CHURCH_STATE_INFO = 'church-hub-sync-state-v1'

/**
 * The state, sealed (sealJson) and bound to its church's id. Without
 * SYNC_SECRET it is unreadable, even from a public bucket.
 */
export function encryptState(state: ChurchState, secret: string): Promise<Uint8Array> {
  return sealJson(state, state.id, secret, CHURCH_STATE_INFO)
}
