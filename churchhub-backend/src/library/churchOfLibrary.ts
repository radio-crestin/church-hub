import type { SyncStore } from '../sync/state/ChurchState'
import { churchOfSource } from './churchOfSource'
import { isOwnedLibraryId, readLibraryOwner } from './libraryOwner'

/**
 * The church a shared library belongs to: for a current share (`lib_…`)
 * the one recorded on its first write, for a released app's share
 * (`<churchId>-…`) the one its id names. Null for no church's (the curated
 * libraries) or a current share never written.
 */
export function churchOfLibrary(
  store: SyncStore,
  sourceId: string
): Promise<string | null> {
  return isOwnedLibraryId(sourceId)
    ? readLibraryOwner(store, sourceId)
    : Promise.resolve(churchOfSource(sourceId))
}
