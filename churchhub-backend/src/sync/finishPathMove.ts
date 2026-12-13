import { clearStalePrefixes } from './clearStalePrefixes'
import { publishHead } from './publishHead'
import type { ChurchState, SyncStore } from './state/ChurchState'

/**
 * Once a moved path is saved (at `etag`): head.json goes up under the new
 * prefix, then the objects under the old one are deleted
 * (clearStalePrefixes, resumed on later requests when there are many), so
 * a device that still knows the old path reads nothing there.
 */
export async function finishPathMove(
  store: SyncStore,
  state: ChurchState,
  etag: string
): Promise<void> {
  await publishHead(store, state, etag)
  await clearStalePrefixes(store, state.id)
}
