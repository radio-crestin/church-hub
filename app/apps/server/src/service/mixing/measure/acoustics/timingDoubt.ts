import { captureSnr } from './captureSnr'
import { TIMING_THRESHOLDS } from './timingThresholds'
import { type Said, said } from '../said'
import type { CaptureRecord } from '../store/types'

/**
 * Why a speaker's arrival time is a guess from its captures' noise, or
 * undefined: its worst capture judged on its own scale (the IR's
 * peak-to-noise, or an older session's recording SNR).
 */
export function timingDoubt(
  name: string,
  captures: CaptureRecord[],
): Said | undefined {
  const figures = captures.map(captureSnr).filter((s) => s !== undefined)
  // undefined when no capture has a figure on that scale
  const worst = (scale: 'ir' | 'recording') => {
    const db = figures.filter((s) => s.scale === scale).map((s) => s.db)
    return db.length ? Math.min(...db) : undefined
  }
  const ir = worst('ir')
  if (ir !== undefined && ir < TIMING_THRESHOLDS.irSnrDb) {
    const db = Math.round(ir)
    const min = TIMING_THRESHOLDS.irSnrDb
    return said(
      `${name} was captured at ${db} dB IR peak-to-noise (under the ${min} dB its direct sound needs)`,
      'alignment.noisyIr',
      { name, db, min },
    )
  }
  const recording = worst('recording')
  if (recording !== undefined && recording < TIMING_THRESHOLDS.recordingSnrDb) {
    const db = Math.round(recording)
    const min = TIMING_THRESHOLDS.recordingSnrDb
    return said(
      `${name} was captured at ${db} dB SNR (under ${min} dB)`,
      'alignment.noisyRecording',
      { name, db, min },
    )
  }
  return undefined
}
