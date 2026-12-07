import { churchOfLibrary } from '../library/churchOfLibrary'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import type { PublicSource } from './PublicContent'

/** 403 unless every library is the church's: it can't publish another's. */
export async function requireOwnSources(
  store: SyncStore,
  churchId: string,
  sources: PublicSource[]
): Promise<void> {
  const owners = await Promise.all(
    sources.map(({ sourceId }) => churchOfLibrary(store, sourceId))
  )
  if (owners.some((owner) => owner !== churchId)) {
    throw new SyncError(403, 'forbidden', 'The library is not this church’s')
  }
}
