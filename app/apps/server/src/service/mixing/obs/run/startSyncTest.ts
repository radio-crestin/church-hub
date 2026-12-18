import { randomBytes } from 'node:crypto'

import { cancelSyncTest } from './cancelSyncTest'
import { recoverSyncTest } from './recoverSyncTest'
import { signalPageUrls } from './signalPageUrls'
import { liveRun, setLiveRun } from './syncState'
import { scheduleSync } from './syncTimer'
import { MixingConflictError } from '../../console/mixingErrors'
import { pickCameras } from '../inventory/pickCameras'
import { pickMixerAudio } from '../inventory/pickMixerAudio'
import { readInventory } from '../inventory/readInventory'
import { obsRequester } from '../obsRequester'
import { prepareTestScene } from '../sync/prepareTestScene'
import { SYNC_PATTERN } from '../sync/syncPattern'
import type { SyncRun } from '../types'

export interface StartOptions {
  /** OBS input names; the cameras visible in `scene` (or in some scene) when left out. */
  cameras?: string[]
  /** The OBS scene whose cameras to measure. */
  scene?: string
  /** The OBS audio input that carries the mixer; the one the stream uses when left out. */
  audioInput?: string
  /** Distance from the flash screen's speaker to the mic that hears it, in metres. */
  micDistanceM?: number
  allowWhileStreaming?: boolean
}

const WAIT_FOR_PAGE_MS = 5 * 60_000

/**
 * Starts a camera sync test: every camera side by side in a test scene on
 * program, only the mixer audio unmuted, then it waits for a flash screen.
 */
export async function startSyncTest(
  options: StartOptions = {},
): Promise<SyncRun> {
  const running = liveRun()
  if (running) {
    throw new MixingConflictError(
      `A sync test is already ${running.status === 'waiting' ? 'waiting for its flash screen' : 'running'}: wait for it, or cancel it (obs_sync_cancel).`,
    )
  }
  const obs = obsRequester()
  await recoverSyncTest(obs)
  const inventory = await readInventory(obs)
  if (inventory.recording) {
    throw new MixingConflictError(
      'OBS is recording: stop that recording first (the test records a short clip of its own).',
    )
  }
  if (inventory.streaming && !options.allowWhileStreaming) {
    throw new MixingConflictError(
      'OBS is live: the test puts all cameras side by side on program, and viewers would see it. Run it before going live, or allow it while streaming.',
    )
  }
  const scene = options.scene ?? null
  const { cameras, leftOut } = await pickCameras(
    obs,
    inventory,
    options.cameras,
    scene,
  )
  const audio = await pickMixerAudio(obs, inventory, options.audioInput)
  const id = randomBytes(12).toString('base64url')
  const restore = await prepareTestScene(
    obs,
    cameras.map((c) => c.name),
    audio.name,
    inventory.video,
  )
  const now = new Date().toISOString()
  const run: SyncRun = {
    id,
    status: 'waiting',
    createdAt: now,
    updatedAt: now,
    scene,
    cameras: cameras.map((c) => ({
      name: c.name,
      renderDelayMs: c.renderDelayMs,
    })),
    ...(leftOut.length > 0 && { leftOutCameras: leftOut }),
    audio: { name: audio.name, syncOffsetMs: audio.syncOffsetMs },
    micDistanceM: options.micDistanceM ?? 0,
    pattern: SYNC_PATTERN,
    page: signalPageUrls(id),
    restore,
  }
  setLiveRun(run)
  scheduleSync(
    WAIT_FOR_PAGE_MS,
    () =>
      void cancelSyncTest(
        id,
        'Nobody started the flash screen within 5 minutes; OBS is back as it was.',
      ),
  )
  return run
}
