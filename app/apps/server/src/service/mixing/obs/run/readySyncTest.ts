import { endSyncTest } from './endSyncTest'
import { finishSyncTest } from './finishSyncTest'
import { liveRun, patchRun } from './syncState'
import { clearSyncTimer, scheduleSync } from './syncTimer'
import { MixingConflictError } from '../../console/mixingErrors'
import { obsRequester } from '../obsRequester'
import { retakeOffset } from '../sync/retakeOffset'
import { patternDurationMs } from '../sync/syncPattern'
import type { SyncPattern } from '../types'

/** After the last flash: the slowest camera's picture is still on its way. */
export const TAIL_MS = 2500
const STARTED = 'OBS_WEBSOCKET_OUTPUT_STARTED'

/** The flash screen is about to start: OBS records, then the screen is told to go. */
export async function readySyncTest(
  token: string,
): Promise<{ go: true; pattern: SyncPattern }> {
  const run = liveRun()
  if (!run || run.token !== token) {
    throw new MixingConflictError('This sync test is over: start a new one.')
  }
  if (run.status !== 'waiting') {
    throw new MixingConflictError(
      run.status === 'recording'
        ? 'The test is already running on another screen.'
        : 'This sync test is over: start a new one.',
    )
  }
  clearSyncTimer()
  const obs = obsRequester()
  const started = obs.waitForEvent<{ outputState: string }>(
    'RecordStateChanged',
    (e) => e.outputState === STARTED,
    10_000,
  )
  try {
    // Measured where their offsets put them, not where a gap in their sound left them.
    await Promise.all(
      [run.audio, run.other].map(
        (sound) => sound && retakeOffset(obs, sound.name),
      ),
    )
    await obs.request('StartRecord')
    if (run.restore) run.restore.recording = true
    await started
  } catch (error) {
    // The wait for the recording is moot now; its own timeout would only be an unhandled rejection.
    started.catch(() => undefined)
    const message = error instanceof Error ? error.message : String(error)
    await endSyncTest(
      run,
      'failed',
      `OBS could not start recording: ${message}`,
    )
    throw new MixingConflictError(`OBS could not start recording: ${message}`)
  }
  patchRun({ status: 'recording' })
  // If the screen never says it is done (closed, asleep), stop anyway.
  scheduleSync(
    patternDurationMs(run.pattern) + TAIL_MS + 5000,
    () => void finishSyncTest(),
  )
  return { go: true, pattern: run.pattern }
}
