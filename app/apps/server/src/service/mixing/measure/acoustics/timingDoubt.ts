import { captureSnr } from './captureSnr'
import { TIMING_THRESHOLDS } from './timingThresholds'
import type { CaptureRecord } from '../store/types'

/**
 * Why a speaker's arrival time is a guess from its captures' noise, or
 * undefined: its worst capture judged on its own scale (the IR's
 * peak-to-noise, or an older session's recording SNR).
 */
export function timingDoubt(
  name: string,
  captures: CaptureRecord[],
): string | undefined {
  const figures = captures.map(captureSnr).filter((s) => s !== undefined)
  // undefined when no capture has a figure on that scale
  const worst = (scale: 'ir' | 'recording') => {
    const db = figures.filter((s) => s.scale === scale).map((s) => s.db)
    return db.length ? Math.min(...db) : undefined
  }
  const ir = worst('ir')
  if (ir !== undefined && ir < TIMING_THRESHOLDS.irSnrDb) {
    return `${name} was captured at ${Math.round(ir)} dB IR peak-to-noise (under the ${TIMING_THRESHOLDS.irSnrDb} dB its direct sound needs)`
  }
  const recording = worst('recording')
  if (recording !== undefined && recording < TIMING_THRESHOLDS.recordingSnrDb) {
    return `${name} was captured at ${Math.round(recording)} dB SNR (under ${TIMING_THRESHOLDS.recordingSnrDb} dB)`
  }
  return undefined
}
