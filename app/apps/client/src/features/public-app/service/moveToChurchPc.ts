import { createLogger } from '~/utils/logger'
import { getChurchBinding } from './churchBinding'

const logger = createLogger('public-app')

const LAST_TRY_KEY = 'church-hub-pc-live-reload'
/** A PC this browser couldn't reach is tried again after this long at most. */
const RETRY_AFTER_MS = 60_000

/**
 * The church PC took the live state while this browser ran the church's
 * server (T-3044): the page starts again, and its start reaches the PC
 * over WebRTC first. A PC it can't reach (no remote access, the start
 * just failed) leaves the page on its own server, following the PC's
 * slides through the backend, until it is worth trying again.
 */
export function moveToChurchPc(): void {
  if (!getChurchBinding()?.pcSignalId) return
  const lastTry = Number(sessionStorage.getItem(LAST_TRY_KEY) ?? 0)
  if (Date.now() - lastTry < RETRY_AFTER_MS) return
  sessionStorage.setItem(LAST_TRY_KEY, String(Date.now()))
  logger.info('The church computer presents now: moving to it')
  window.location.reload()
}
