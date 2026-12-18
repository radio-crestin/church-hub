import type { CaptureRecord } from '../store/types'

/** A capture's signal-to-noise on its own scale (the IR's peak-to-noise, else the recording's), or undefined. */
export function captureSnr(
  capture: Pick<CaptureRecord, 'irSnrDb' | 'snrDb'>,
): { scale: 'ir' | 'recording'; db: number } | undefined {
  const ir = capture.irSnrDb?.broadband
  if (typeof ir === 'number' && Number.isFinite(ir)) {
    return { scale: 'ir', db: ir }
  }
  if (typeof capture.snrDb === 'number' && Number.isFinite(capture.snrDb)) {
    return { scale: 'recording', db: capture.snrDb }
  }
  return undefined
}
