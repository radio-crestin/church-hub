import { endSyncTest } from './endSyncTest'
import { keepClip } from './keepClip'
import { putBackObs } from './putBackObs'
import { liveRun, patchRun } from './syncState'
import { clearSyncTimer } from './syncTimer'
import { mixingLogger } from '../../logger'
import { seeCard } from '../hold/seeCard'
import { stalled } from '../hold/surePlace'
import { obsRequester } from '../obsRequester'
import { measureClip } from '../sync/measureClip'
import type { SyncRun } from '../types'

let finishing: Promise<void> | null = null

const STOPPED = 'OBS_WEBSOCKET_OUTPUT_STOPPED'

/** What the test heard of a sound on a computer that stalled is right only until OBS opens the card again. */
async function noteUnsure({ audio, other }: SyncRun): Promise<void> {
  await seeCard()
  for (const sound of [audio, other]) {
    if (sound && stalled(sound.name)) sound.unsure = Date.now()
  }
}

/** Stops OBS's recording, puts OBS back and keeps the clip; returns where it is. */
async function stopRecording(run: SyncRun): Promise<string> {
  const obs = obsRequester()
  const stopped = obs
    .waitForEvent<{ outputState: string; outputPath?: string }>(
      'RecordStateChanged',
      (e) => e.outputState === STOPPED,
      20_000,
    )
    .catch((error: unknown) => {
      mixingLogger.debug('OBS sent no recording-stopped event', {
        error: String(error),
      })
      return null
    })
  const { outputPath } = await obs.request<{ outputPath?: string }>(
    'StopRecord',
  )
  // This clip is kept and measured, not deleted with OBS's put back.
  if (run.restore) delete run.restore.recording
  const saved = (await stopped)?.outputPath || outputPath
  await putBackObs(obs, run)
  if (!saved) throw new Error('OBS did not say where it saved the recording.')
  return keepClip(saved, run.id)
}

async function stopAndMeasure(): Promise<void> {
  const run = liveRun()
  if (!run || run.status !== 'recording') return
  clearSyncTimer()
  patchRun({ status: 'analyzing' })
  try {
    await noteUnsure(run)
    const clip = await stopRecording(run)
    patchRun({ clip })
    const measured = await measureClip(clip, run)
    // Cancelled, or failed with OBS, while it measured: that stands.
    if (liveRun() !== run) return
    patchRun(measured)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    mixingLogger.warn('OBS sync test failed', { error: message })
    if (liveRun() === run) await endSyncTest(run, 'failed', message)
  }
}

/** Stops the recording, puts OBS back and measures each camera; once, however often it is asked. */
export function finishSyncTest(): Promise<void> {
  finishing ??= stopAndMeasure().finally(() => {
    finishing = null
  })
  return finishing
}
