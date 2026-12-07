import { isApplyingLiveState } from './applyLiveState'
import { createLiveSession, type LiveSession } from './createLiveSession'
import type { LiveTarget } from './liveRequest'
import { resetShownLive } from './liveShown'
import { toLiveState } from './toLiveState'
import type { LiveLease } from './types'
import { createLogger } from '../../utils/logger'
import { onPresentationStateBroadcast } from '../../websocket'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getInstallation } from '../sync/cloud/getInstallation'
import { getSyncConfig } from '../sync/syncConfigStore'

const logger = createLogger('live-sync')

/** How often the church identity is checked (connected, changed, left). */
const CHECK_EVERY_MS = 15_000
/** How long a PC shutting down waits to let its lease go. */
const RELEASE_TIMEOUT_MS = 1500

let session: LiveSession | null = null
let sessionKey: string | null = null
let timer: ReturnType<typeof setInterval> | null = null
let onPcLive: (lease: LiveLease | null) => void = () => {}

/** The church this device syncs with in the cloud, or null when none. */
async function currentTarget(): Promise<LiveTarget | null> {
  const config = await getSyncConfig()
  if (!config.syncEnabled || config.transport !== 'cloud') return null
  const identity = await getCloudIdentity()
  if (!identity) return null
  return {
    serviceUrl: identity.serviceUrl,
    churchId: identity.churchId,
    token: identity.serverToken,
  }
}

/** Opens the session for the current church, closing one for another. */
async function follow(): Promise<void> {
  const target = await currentTarget()
  const key = target
    ? `${target.serviceUrl}|${target.churchId}|${target.token}`
    : null
  if (key === sessionKey) return
  await session?.stop()
  session = null
  sessionKey = key
  resetShownLive()
  if (!target) return
  // A PC has an installation of its own; a browser server has none.
  session = createLiveSession(target, {
    isPc: getInstallation() !== null,
    onPcLive,
  })
  logger.info('Following the church’s live state')
}

/**
 * Keeps this device's screens in step with the church's other devices
 * through the backend (T-3044): every change shown here is published, and
 * what the others publish is shown here. Runs once cloud sync is on; on the
 * church PC it also holds the lease that makes the PC the one presenting.
 * `options.onPcLive`: a browser server hears the PC took over.
 */
export function startLiveSync(
  options: { onPcLive?: (lease: LiveLease | null) => void } = {},
): void {
  if (timer) return
  if (options.onPcLive) onPcLive = options.onPcLive
  onPresentationStateBroadcast((state) => {
    if (!session || isApplyingLiveState()) return
    session.publishLocal(toLiveState(state))
  })
  const check = () =>
    follow().catch((error) => logger.error(`Live sync failed: ${error}`))
  void check()
  timer = setInterval(check, CHECK_EVERY_MS)
}

/** Lets the church's live state go (the PC's lease first), within a moment. */
export async function stopLiveSync(): Promise<void> {
  if (timer) clearInterval(timer)
  timer = null
  const stopping = session?.stop()
  session = null
  sessionKey = null
  await Promise.race([
    stopping,
    new Promise((resolve) => setTimeout(resolve, RELEASE_TIMEOUT_MS)),
  ])
}
