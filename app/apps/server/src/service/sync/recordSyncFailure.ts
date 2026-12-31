import { getSyncConfig, upsertSyncConfig } from './syncConfigStore'
import { UPDATE_REQUIRED } from './syncFormat'
import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'
import {
  announceBackendStatus,
  isServiceUnreachable,
  markReachable,
  markUnreachable,
} from '../backend'

const logger = createLogger('sync')

/** What `lastError` holds while the sync service doesn't answer. */
export const SERVICE_UNREACHABLE = 'service_unreachable'

/**
 * Keeps a failed cycle's error for the UI and returns it. A service that
 * doesn't answer is an outage the app rides out (logged once, retried with
 * backoff, shown as "not synced"); a version too old to sync is said once
 * (UPDATE_REQUIRED); any other failure is logged as an error.
 */
export async function recordSyncFailure(error: unknown): Promise<string> {
  if (isServiceUnreachable(error)) {
    markUnreachable('sync', error)
    await upsertSyncConfig({ lastError: SERVICE_UNREACHABLE })
    return SERVICE_UNREACHABLE
  }
  const message = toErrorMessage(error)
  if (message === UPDATE_REQUIRED) {
    const { lastError } = await getSyncConfig()
    if (lastError === UPDATE_REQUIRED) return UPDATE_REQUIRED
    logger.warning('Sync stopped until Church Hub is updated; edits wait')
    markReachable('sync')
    await upsertSyncConfig({ lastError: UPDATE_REQUIRED })
    announceBackendStatus()
    return UPDATE_REQUIRED
  }
  logger.error(`Sync cycle failed: ${message}`)
  await upsertSyncConfig({ lastError: message })
  return message
}
