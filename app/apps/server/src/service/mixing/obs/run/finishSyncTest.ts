import { keepClip } from './keepClip'
import { putBackObs } from './putBackObs'
import { liveRun, patchRun } from './syncState'
import { clearSyncTimer } from './syncTimer'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'
import { measureClip } from '../sync/measureClip'

let finishing: Promise<void> | null = null

const STOPPED = 'OBS_WEBSOCKET_OUTPUT_STOPPED'

async function stopAndMeasure(): Promise<void> {
  const run = liveRun()
  if (!run || run.status !== 'recording') return
  clearSyncTimer()
  patchRun({ status: 'analyzing' })
  try {
    const obs = obsRequester()
    const stopped = obs
      .waitForEvent<{ outputState: string; outputPath?: string }>(
        'RecordStateChanged',
        (e) => e.outputState === STOPPED,
        20_000,
      )
      .catch(() => null)
    const { outputPath } = await obs.request<{ outputPath?: string }>(
      'StopRecord',
    )
    const saved = (await stopped)?.outputPath || outputPath
    await putBackObs(obs, run)
    if (!saved) throw new Error('OBS did not say where it saved the recording.')
    const clip = keepClip(saved, run.id)
    patchRun({ clip })
    patchRun(await measureClip(clip, run))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    mixingLogger.warn('OBS sync test failed', { error: message })
    if (run.restore)
      await putBackObs(obsRequester(), run).catch(() => undefined)
    patchRun({ status: 'failed', error: message })
  }
}

/** Stops the recording, puts OBS back and measures each camera; once, however often it is asked. */
export function finishSyncTest(): Promise<void> {
  finishing ??= stopAndMeasure().finally(() => {
    finishing = null
  })
  return finishing
}
