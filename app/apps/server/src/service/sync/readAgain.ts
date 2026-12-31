import { getInstallation } from './cloud/getInstallation'
import type { SyncTransport } from './syncConfigStore'
import { unreadNames } from './unknown-fields/knownNames'
import { isOnAir } from '../after-update'
import { announceBackendStatus } from '../backend'
import { isFollowingRemoteLive } from '../live-sync/liveShown'

/**
 * No service lasts this long: a screen left on for days (a clock, a logo)
 * never keeps a church from syncing.
 */
const LONGEST_SERVICE_MS = 6 * 60 * 60 * 1000

let waitingSince: number | null = null

/** A service runs from this device: a phone that only follows one doesn't count. */
const servesNow = () =>
  isOnAir() && !(getInstallation() === null && isFollowingRemoteLive())

/**
 * After an update that reads more of the church than the version before it:
 * `now`, the next sync reads the whole church again; `later`, a service
 * runs, and until it ends the kinds of rows it skipped something of aren't
 * sent either (typesNotReadYet). `no`: nothing was skipped.
 */
export function readAgain(transport: SyncTransport): 'no' | 'now' | 'later' {
  if (unreadNames(transport).size === 0) return 'no'
  if (!servesNow()) return 'now'
  waitingSince ??= Date.now()
  return Date.now() - waitingSince < LONGEST_SERVICE_MS ? 'later' : 'now'
}

let isWaiting = false

/** Whether changes made here wait for a service to end (readAgain). */
export const waitsForService = (): boolean => isWaiting

/** A sync found it must wait, or need not any more: pages hear of a change. */
export function noteWaiting(waits: boolean): void {
  if (!waits) waitingSince = null
  if (waits === isWaiting) return
  isWaiting = waits
  announceBackendStatus()
}
