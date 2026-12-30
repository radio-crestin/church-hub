import { randomBytes } from 'node:crypto'

import { announceProgramScene } from './announceProgramScene'
import { cancelSyncTest } from './cancelSyncTest'
import { whileStarting } from './isSyncTestRunning'
import { recoverSyncTest } from './recoverSyncTest'
import { signalPageUrls } from './signalPageUrls'
import { liveRun, setLiveRun } from './syncState'
import { scheduleSync } from './syncTimer'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { MixingConflictError } from '../../console/mixingErrors'
import { reopenInput } from '../hold/reopenInput'
import { seeCard } from '../hold/seeCard'
import { soundDelay } from '../hold/soundDelay'
import { pickCameras } from '../inventory/pickCameras'
import { pickMixerAudio } from '../inventory/pickMixerAudio'
import { pickOtherSound } from '../inventory/pickOtherSound'
import { readInventory } from '../inventory/readInventory'
import { userDelayMs } from '../inventory/userDelayMs'
import { type ObsRequester, obsRequester } from '../obsRequester'
import { requireOwnSound } from '../owner/requireOwnSound'
import { isSwitchingObs } from '../sound/switchingObs'
import { prepareTestScene } from '../sync/prepareTestScene'
import { SYNC_PATTERN, TWO_SOUNDS_PATTERN } from '../sync/syncPattern'
import type { MeasuredSound, ObsAudioInput, SyncRun } from '../types'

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

/** A sound as the test finds it; the mixer's with how late it is now, so it can be kept in sync later. */
async function asFound(
  obs: ObsRequester,
  { name, syncOffsetMs, looksLikeMixer }: ObsAudioInput,
): Promise<MeasuredSound> {
  return {
    name,
    syncOffsetMs,
    ...(looksLikeMixer && { delayMs: await soundDelay(obs, name) }),
  }
}

/** Sets the test up on OBS while holding it: its scene, its mutes, then it goes live. */
async function setUpSyncTest(options: StartOptions): Promise<SyncRun> {
  const obs = obsRequester()
  if (isSwitchingObs()) {
    throw new MixingConflictError(
      "OBS's sound is being switched: try again in a moment.",
    )
  }
  await requireOwnSound(obs)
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
  const other = pickOtherSound(inventory, audio)
  const straight = [audio, other].filter(
    (sound) => sound?.looksLikeMixer && sound.name !== OBS_FEED,
  )
  // Whether the computer stalls from here on, and not before.
  if (straight.length > 0) await seeCard({ testing: true })
  // Measured where OBS plays the card's sound from the start, and nobody hears the gap.
  for (const sound of inventory.streaming ? [] : straight) {
    if (sound) await reopenInput(obs, sound.name)
  }
  const restore = await prepareTestScene(
    obs,
    cameras.map((c) => c.name),
    [audio.name, ...(other ? [other.name] : [])],
    inventory.video,
  )
  const now = new Date().toISOString()
  const token = randomBytes(12).toString('base64url')
  const run: SyncRun = {
    id: randomBytes(9).toString('base64url'),
    token,
    status: 'waiting',
    createdAt: now,
    updatedAt: now,
    scene,
    cameras: cameras.map((c) => ({
      name: c.name,
      renderDelayMs: c.renderDelayMs,
      userDelayMs: userDelayMs(c),
    })),
    ...(leftOut.length > 0 && { leftOutCameras: leftOut }),
    audio: await asFound(obs, audio),
    ...(other && { other: await asFound(obs, other) }),
    micDistanceM: options.micDistanceM ?? 0,
    pattern: other ? TWO_SOUNDS_PATTERN : SYNC_PATTERN,
    page: signalPageUrls(token),
    restore,
  }
  setLiveRun(run)
  return run
}

/**
 * Starts a camera sync test: every camera side by side in a test scene on
 * program, only the mixer audio unmuted (its other way into OBS takes over
 * halfway, when there is one), then it waits for a flash screen.
 * OBS is held from the first change, so nothing follows the test scene.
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
  let run: SyncRun
  try {
    run = await whileStarting(() => setUpSyncTest(options))
  } catch (error) {
    // Whatever it changed is back: follow the scene OBS is on.
    await announceProgramScene()
    throw error
  }
  scheduleSync(
    WAIT_FOR_PAGE_MS,
    () =>
      void cancelSyncTest(
        run.token,
        'Nobody started the flash screen within 5 minutes; OBS is back as it was.',
      ),
  )
  return run
}
