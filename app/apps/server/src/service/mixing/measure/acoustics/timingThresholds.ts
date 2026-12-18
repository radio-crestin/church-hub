/**
 * When a capture's arrival time is too uncertain to align speakers by.
 * - `irSnrDb`: the impulse response's peak-to-noise its direct sound needs:
 *   20 dB for the onset (read at a tenth of the peak) plus 5 dB for the
 *   noise's own peaks.
 * - `recordingSnrDb`: the same for sessions that only kept the recording's
 *   SNR (`snrDb`), a figure 30-47 dB lower than the IR's for one capture,
 *   so never compared with it.
 * - `confidence`: the analysis's direct-sound clarity (its polarity
 *   confidence, 0..1) under which an arrival is a guess.
 */
export const TIMING_THRESHOLDS = {
  irSnrDb: 25,
  recordingSnrDb: 20,
  confidence: 0.3,
} as const
