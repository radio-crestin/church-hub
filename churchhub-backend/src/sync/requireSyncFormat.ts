import { SyncError } from './SyncError'
import type { Bindings } from '../types'

/**
 * The lowest sync format a write may be in (docs/sync-format.md): 1 takes
 * every version of the app, 2 those that keep the fields they don't know
 * (v0.1.129). The one number that says which versions still sync; the user
 * decides when it goes up. SYNC_LOWEST_FORMAT sets another.
 */
const LOWEST_FORMAT = 1

/** An app that names no format is from before there was one. */
const FIRST_FORMAT = 1

/**
 * Refuses a write (`{ format, changes }`) in a format too old, before any of
 * it is looked at. 426, never 401, 403 or 404: those make an app drop its
 * church or roll its edits back; for this one every version keeps them
 * queued. Older versions show the text as it is.
 */
export function requireSyncFormat(body: unknown, env: Bindings): void {
  const lowest = Number(env.SYNC_LOWEST_FORMAT) || LOWEST_FORMAT
  const named = (body as { format?: unknown } | null)?.format
  const format = Number.isInteger(named) ? (named as number) : FIRST_FORMAT
  if (format >= lowest) return
  throw new SyncError(
    426,
    'update_required',
    'This version of Church Hub is too old to sync. Update Church Hub: your changes stay on this device and sync after the update.'
  )
}
