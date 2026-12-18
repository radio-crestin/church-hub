import type { LevelChoice, SweepAnswer } from './types'

/** Under this much over the room's noise, the probe was not heard: its peak says nothing about the speaker. */
const HEARD_OVER_NOISE_DB = 10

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
): { levelDbfs: number; warnings: string[] } {
  const wanted = probeDbfs + level.targetPeakDbfs - probe.peakDbfs
  const levelDbfs = Math.round(Math.min(wanted, level.maxLevelDbfs) * 10) / 10
  const heard = probe.peakDbfs - probe.noiseFloorDbfs >= HEARD_OVER_NOISE_DB
  return {
    levelDbfs,
    warnings: heard
      ? []
      : [
          `The ${probeDbfs} dBFS probe sweep was not heard over the room (peak ${probe.peakDbfs} dBFS, noise ${probe.noiseFloorDbfs} dBFS), so the sweep played at ${levelDbfs} dBFS: if the recording has no sweep in it, check the routing, the amp and the speaker.`,
        ],
  }
}
