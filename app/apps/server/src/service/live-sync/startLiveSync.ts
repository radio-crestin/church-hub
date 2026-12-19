import { isApplyingLiveState } from './applyLiveState'
import { createLiveSession, type LiveSession } from './createLiveSession'
import { resetShownLive } from './liveShown'
import type { LiveTarget } from './liveUrl'
import { toLiveState } from './toLiveState'
import type { LiveLease } from './types'
import { createLogger } from '../../utils/logger'
import { onPresentationStateBroadcast } from '../../websocket'
import type { LiveMeshPort } from '../live-mesh/types'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { onCloudTargetChange } from '../sync/cloud/cloudTargetChanges'
import { getInstallation } from '../sync/cloud/getInstallation'
import { getSyncConfig } from '../sync/syncConfigStore'

const logger = createLogger('live-sync')

/**
 * The church identity is checked as it changes (onCloudTargetChange), and
 * this often besides: for what changes it without telling (a restore).
 */
const CHECK_EVERY_MS = 5 * 60_000
/** How long a PC shutting down waits to let its lease go. */
const RELEASE_TIMEOUT_MS = 1500

/** A church's mesh as its host opens it: the PC's own, or the page's bridged. */
export type OpenMesh = (
  target: LiveTarget,
) => LiveMeshPort & { stop?: () => Promise<void> }

let session: LiveSession | null = null
let mesh: ReturnType<OpenMesh> | null = null
let sessionKey: string | null = null
let timer: ReturnType<typeof setInterval> | null = null
let onPcLive: (lease: LiveLease | null) => void = () => {}
let openMesh: OpenMesh | null = null
let stopListening = () => {}
/** The checks in a row: one at a time, so two never open two sessions. */
let checking: Promise<void> = Promise.resolve()

/** Follows the church identity as it is now, after the check before. */
function check(): Promise<void> {
  checking = checking
    // Live sync stopped meanwhile: nothing is opened again.
    .then(() => (timer ? follow() : undefined))
    .catch((error) => logger.error(`Live sync failed: ${error}`))
  return checking
}

/** Closes the church's session and mesh; nothing reaches them once called. */
function stopSession(): Promise<unknown> {
  const stopping = Promise.all([session?.stop(), mesh?.stop?.()])
  session = null
  mesh = null
  return stopping
}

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
  await stopSession()
  sessionKey = key
  resetShownLive()
  if (!target) return
  mesh = openMesh?.(target) ?? null
  // A PC has an installation of its own; a browser server has none.
  session = createLiveSession(target, {
    isPc: getInstallation() !== null,
    onPcLive,
    mesh: mesh ?? undefined,
  })
  logger.info('Following the church’s live state')
}

/**
 * Keeps this device's screens in step with the church's other devices
 * through the backend (T-3044): every change shown here is published, and
 * what the others publish is shown here. Runs once cloud sync is on; on the
 * church PC it also holds the lease that makes the PC the one presenting.
 * `options.onPcLive`: a browser server hears the PC took over;
 * `options.openMesh`: the church's WebRTC mesh, opened with each session.
 */
export function startLiveSync(
  options: {
    onPcLive?: (lease: LiveLease | null) => void
    openMesh?: OpenMesh
  } = {},
): void {
  if (timer) return
  if (options.onPcLive) onPcLive = options.onPcLive
  if (options.openMesh) openMesh = options.openMesh
  onPresentationStateBroadcast((state) => {
    if (!session || isApplyingLiveState()) return
    session.publishChange(toLiveState(state))
  })
  timer = setInterval(check, CHECK_EVERY_MS)
  stopListening = onCloudTargetChange(() => void check())
  void check()
}

/** Lets the church's live state go (the PC's lease first), within a moment. */
export async function stopLiveSync(): Promise<void> {
  if (timer) clearInterval(timer)
  timer = null
  stopListening()
  const stopping = stopSession()
  sessionKey = null
  await Promise.race([
    stopping,
    new Promise((resolve) => setTimeout(resolve, RELEASE_TIMEOUT_MS)),
  ])
}
