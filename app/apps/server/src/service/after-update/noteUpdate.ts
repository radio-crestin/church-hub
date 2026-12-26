import { saveAfterUpdate } from './afterUpdateFile'
import { isOlderVersion } from '../data-notice/isOlderVersion'
import { readLastAppVersion } from '../data-notice/readLastAppVersion'

/**
 * At startup, before this version is remembered: when an older Church Hub
 * was the last to open this data, notes the update for the app to speak of.
 * Data with no version remembered is an older version's too. Going back to
 * an older version is no update, and forgets the last one.
 */
export function noteUpdate(version: string, hadData: boolean): void {
  if (!hadData) return
  const last = readLastAppVersion()
  if (last === version) return
  if (last !== null && !isOlderVersion(last, version)) {
    return saveAfterUpdate(null)
  }
  saveAfterUpdate({ fromVersion: last, toVersion: version, closed: [] })
}
