import { detectFlashes } from './detectFlashes'
import { gridFor } from './gridFor'
import { hearBeeps } from './hearBeeps'
import { measureDelay } from './measureDelay'
import { measureOther } from './measureOther'
import { planSync } from './planSync'
import { readSyncClip } from './readSyncClip'
import { splitRounds } from './splitRounds'
import { SYNC_PATTERN } from './syncPattern'
import type { CameraResult, SyncRun } from '../types'

const SPEED_OF_SOUND = 343

/**
 * Measures every camera in the test clip against the mixer's beeps, and
 * plans the OBS settings; the mixer's sound by its other way into OBS too,
 * when the test had a second round for it.
 */
export async function measureClip(
  clip: string,
  run: Pick<
    SyncRun,
    'cameras' | 'audio' | 'other' | 'pattern' | 'micDistanceM'
  >,
): Promise<Partial<SyncRun>> {
  const data = await readSyncClip(
    clip,
    gridFor(run.cameras.length),
    run.cameras.length,
  )
  const seen = run.cameras.map((camera, i) => ({
    ...camera,
    ...detectFlashes(data.frameTimes, data.tiles[i] ?? []),
  }))
  const travel = run.micDistanceM / SPEED_OF_SOUND
  const hear = (from?: number, to?: number) => {
    const heard = hearBeeps(data, run.pattern.beepHz, from, to)
    return { ...heard, at: heard.at.map((t) => t - travel) }
  }
  const expected = SYNC_PATTERN.offsetsMs.length
  const clearest = [...seen].sort((a, b) => b.contrast - a.contrast)[0]
  const changeAt = splitRounds(clearest?.onsets ?? [], run.pattern)
  const { at: beeps, snrDb } = hear(undefined, changeAt ?? undefined)
  const frameMs = Math.round(data.frameMs * 10) / 10
  const beepSummary = { found: beeps.length, expected, snrDb }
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
  const results: CameraResult[] = seen.map((camera) => ({
    name: camera.name,
    renderDelayMs: camera.renderDelayMs,
    ...measureDelay(beeps, camera.onsets, expected, data.frameMs),
    flashContrast: Math.round(camera.contrast),
    flashArea: Math.round(camera.flashArea * 100) / 100,
  }))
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
      userDelayMs:
        run.cameras.find(({ name }) => name === r.name)?.userDelayMs ?? 0,
    })),
  )
  const measured = { status: 'measured' as const, beeps: beepSummary, frameMs }
  if (!run.other || changeAt === null) return { ...measured, results, plan }
  const { other, planned } = measureOther(
    run.other,
    hear(changeAt),
    plan.cameras.map((c) => ({
      flashes: seen.find((s) => s.name === c.name)?.onsets ?? [],
      addedMs: c.renderDelayToMs - c.renderDelayFromMs,
    })),
    expected,
    data.frameMs,
  )
  return {
    ...measured,
    results,
    other,
    plan: { ...plan, ...(planned && { other: planned }) },
  }
}
