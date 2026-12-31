import { SYNC_FORMAT } from './constants'

/**
 * What `lastError` holds while this version is too old to sync with its
 * church: nothing is lost, its edits stay queued until it is updated.
 */
export const UPDATE_REQUIRED = 'update_required'

/**
 * Throws UPDATE_REQUIRED for a church's data in a format newer than this
 * version's: it would read it wrong, and write over it.
 */
export function requireKnownFormat(format: number | undefined): void {
  if ((format ?? 1) > SYNC_FORMAT) throw new Error(UPDATE_REQUIRED)
}
