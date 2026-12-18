import type { LevelChoice, SweepAnswer } from './types'
import { type Said, said } from '../said'

/**
 * Under this much over the loudest noise before the sweep, the probe was
 * not heard: its peak says nothing about the speaker. Against the noise's
 * peak, not its RMS: a noise's peak is ~13 dB over its RMS on its own.
 */
const HEARD_OVER_NOISE_DB = 6

/**
 * The stimulus level that brings the mic to the target peak, from a quiet
 * probe sweep played at `probeDbfs` (the mic hears the speaker linearly),
 * never above the cap; with a warning when the probe was not heard, so the
 * sweep plays at the cap.
 */
export function sweepLevel(
  probe: SweepAnswer,
  probeDbfs: number,
  level: LevelChoice,
): { levelDbfs: number; warnings: Said[] } {
  const wanted = probeDbfs + level.targetPeakDbfs - probe.peakDbfs
  const levelDbfs = Math.round(Math.min(wanted, level.maxLevelDbfs) * 10) / 10
  const heard = probe.peakDbfs - probe.noisePeakDbfs >= HEARD_OVER_NOISE_DB
  return {
    levelDbfs,
    warnings: heard
      ? []
      : [
          said(
            `The ${probeDbfs} dBFS probe sweep was not heard over the room (peak ${probe.peakDbfs} dBFS, the noise before it peaked at ${probe.noisePeakDbfs} dBFS), so the sweep played at ${levelDbfs} dBFS: if the recording has no sweep in it, check the routing, the amp and the speaker.`,
            'probeNotHeard',
            {
              probe: probeDbfs,
              peak: probe.peakDbfs,
              noise: probe.noisePeakDbfs,
              level: levelDbfs,
            },
          ),
        ],
  }
}
