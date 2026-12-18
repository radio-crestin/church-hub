import { detectBeeps } from './detectBeeps'
import { detectFlashes } from './detectFlashes'
import { gridFor } from './gridFor'
import { measureDelay } from './measureDelay'
import { planSync } from './planSync'
import { AUDIO_RATE, readSyncClip } from './readSyncClip'
import type { CameraResult, SyncRun } from '../types'

const SPEED_OF_SOUND = 343

/** Measures every camera in the test clip against the mixer's beeps, and plans the OBS settings. */
export async function measureClip(
  clip: string,
  run: Pick<SyncRun, 'cameras' | 'audio' | 'pattern' | 'micDistanceM'>,
): Promise<Partial<SyncRun>> {
  const data = await readSyncClip(
    clip,
    gridFor(run.cameras.length),
    run.cameras.length,
  )
  const detection = detectBeeps(data.audio, AUDIO_RATE, run.pattern.beepHz)
  const travel = run.micDistanceM / SPEED_OF_SOUND
  const beeps = detection.onsets.map((t) => data.audioStart + t - travel)
  const expected = run.pattern.offsetsMs.length
  const frameMs = Math.round(data.frameMs * 10) / 10
  const beepSummary = {
    found: beeps.length,
    expected,
    snrDb: Math.round(detection.snrDb),
  }
  if (beeps.length < Math.min(5, expected)) {
    return {
      status: 'failed',
      beeps: beepSummary,
      frameMs,
      error:
        beeps.length === 0
          ? `No beep reached OBS on "${run.audio.name}". Hold the flash screen's speaker next to a mic that is in the stream mix and turn its volume up (or check that this input is the mixer audio OBS records).`
          : `Only ${beeps.length} of ${expected} beeps reached OBS on "${run.audio.name}": turn the volume up, or hold the speaker closer to the mic.`,
    }
  }
  const results: CameraResult[] = run.cameras.map((camera, i) => {
    const flashes = detectFlashes(data.frameTimes, data.tiles[i] ?? [])
    return {
      name: camera.name,
      renderDelayMs: camera.renderDelayMs,
      ...measureDelay(beeps, flashes.onsets, expected, data.frameMs),
      flashContrast: Math.round(flashes.contrast),
      flashArea: Math.round(flashes.flashArea * 100) / 100,
    }
  })
  const usable = results.filter((r) => r.confidence !== 'low')
  if (usable.length === 0) {
    return {
      status: 'failed',
      beeps: beepSummary,
      frameMs,
      results,
      error:
        'No camera saw the flashes clearly: hold the screen where the cameras see it, brighter and closer.',
    }
  }
  const plan = planSync(
    run.audio,
    usable.map((r) => ({
      name: r.name,
      delayMs: r.delayMs,
      renderDelayMs: r.renderDelayMs,
    })),
  )
  return { status: 'measured', beeps: beepSummary, frameMs, results, plan }
}
