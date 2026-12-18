import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { recordSweep } from './recordSweep'
import { sweepLevel } from './sweepLevel'
import type { LevelChoice, SweepRig } from './types'
import { said } from '../said'
import { SaidInputError } from '../saidInputError'
import type { CaptureRecord } from '../store/types'

/** The probe sweep: quiet enough for any route, loud enough to be heard over a quiet room. */
const PROBE_DBFS = -40
const PROBE_S = 1
/** A recording peaking this close to full scale clipped somewhere: its impulse response is wrong. */
const CLIP_DBFS = -0.5

/**
 * Sweeps one speaker heard at one mic position, its routing already in
 * place: a short quiet probe sweep, then the sweep at the level that brings
 * the mic to the target peak (capped), recorded into the measurement
 * folder's `captures/`. Refuses a mic that clips.
 */
export async function captureSpeaker(
  rig: SweepRig,
  dir: string,
  ids: { speakerId: string; micPositionId: string },
  sweep: { f1: number; f2: number },
  level: LevelChoice,
): Promise<{ record: CaptureRecord; playedDbfs: number }> {
  const name = `${ids.speakerId}__${ids.micPositionId}`
  mkdirSync(join(dir, 'captures'), { recursive: true })
  const probePath = join(dir, 'captures', `${name}-probe.wav`)
  const probe = await recordSweep(rig, probePath, {
    ...sweep,
    durationS: PROBE_S,
    levelDbfs: PROBE_DBFS,
  })
  rmSync(probePath, { force: true })
  if (probe.peakDbfs >= CLIP_DBFS) {
    throw new SaidInputError(
      said(
        `The mic clipped (${probe.peakDbfs} dBFS) during the ${PROBE_DBFS} dBFS probe: turn its gain down (capture_level_check) and measure again.`,
        'probeClipped',
        { peak: probe.peakDbfs, probe: PROBE_DBFS },
      ),
    )
  }
  const played = sweepLevel(probe, PROBE_DBFS, level)
  const recording = join('captures', `${name}.wav`)
  const answer = await recordSweep(rig, join(dir, recording), {
    ...sweep,
    durationS: level.durationS,
    levelDbfs: played.levelDbfs,
  })
  if (answer.peakDbfs >= CLIP_DBFS) {
    throw new SaidInputError(
      said(
        `The mic clipped (${answer.peakDbfs} dBFS) during the sweep at ${played.levelDbfs} dBFS: lower targetPeakDbfs or the mic's gain and measure again.`,
        'sweepClipped',
        { peak: answer.peakDbfs, level: played.levelDbfs },
      ),
    )
  }
  const lost = answer.droppedFrames + answer.starvedFrames
  const warnings = [
    ...played.warnings,
    ...(lost > 0
      ? [
          said(
            `The sound card lost ${lost} frames during the sweep: the recording has gaps, so measure again if the response looks wrong.`,
            'framesLost',
            { count: lost },
          ),
        ]
      : []),
  ]
  return {
    playedDbfs: played.levelDbfs,
    record: {
      ...ids,
      recording,
      sweep: answer.sweep,
      sampleRate: answer.sampleRate,
      peakDbfs: answer.peakDbfs,
      noiseFloorDbfs: answer.noiseFloorDbfs,
      synchronized: true,
      simulated: false,
      warnings: warnings.map((w) => w.text),
      warningTexts: warnings.map((w) => w.said),
      date: new Date().toISOString(),
    },
  }
}
