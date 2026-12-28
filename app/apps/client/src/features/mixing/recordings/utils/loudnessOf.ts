import { FLOOR_DB } from './waveformHeight'

/** What a track's peaks say of its sound: its file couldn't be read, nothing on it, too quiet to show as a waveform. */
export type Loudness =
  | { kind: 'unreadable' | 'silent' | 'heard' }
  | { kind: 'quiet'; db: number }

export function loudnessOf(peaks: number[]): Loudness {
  if (peaks.length === 0) return { kind: 'unreadable' }
  const loudest = peaks.reduce((max, peak) => Math.max(max, peak), 0)
  if (loudest === 0) return { kind: 'silent' }
  const db = Math.round(20 * Math.log10(loudest))
  return db <= FLOOR_DB ? { kind: 'quiet', db } : { kind: 'heard' }
}
