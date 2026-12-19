import { LEVEL_PRESETS } from './levelPresets'
import type { LevelChoice, LevelPreset } from './types'

/** The preset's numbers, each one the caller gave overriding it. */
export function resolveLevel(
  preset: LevelPreset,
  given: Partial<LevelChoice>,
): LevelChoice {
  const base = LEVEL_PRESETS[preset]
  return {
    maxLevelDbfs: given.maxLevelDbfs ?? base.maxLevelDbfs,
    targetPeakDbfs: given.targetPeakDbfs ?? base.targetPeakDbfs,
    durationS: given.durationS ?? base.durationS,
    repeats: given.repeats ?? base.repeats,
  }
}
