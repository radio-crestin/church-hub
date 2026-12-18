import type { LevelChoice, LevelPreset } from './types'

/**
 * The sweep levels per situation. quiet (a hall with neighbours or people in
 * the building) caps the stimulus 6 dB lower and aims 6 dB lower at the mic,
 * and plays a sweep four times as long to win back those 6 dB of SNR (as
 * averaging four sweeps would).
 */
export const LEVEL_PRESETS: Record<LevelPreset, LevelChoice> = {
  normal: { maxLevelDbfs: -10, targetPeakDbfs: -20, durationS: 5 },
  quiet: { maxLevelDbfs: -16, targetPeakDbfs: -26, durationS: 20 },
}
