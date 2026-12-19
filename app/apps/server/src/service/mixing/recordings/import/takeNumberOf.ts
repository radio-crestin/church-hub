import { baseName } from './baseName'

/** "Archive_Track 3_Take 12.wav" → 12: the take number Waveform (and others) put in a recorded file's name. */
export function takeNumberOf(ref: string): number | undefined {
  const base = baseName(ref).replace(/\.[^.]+$/, '')
  const m = /(?:^|[_\s-])take[_\s-]?(\d+)$/i.exec(base)
  return m ? Number(m[1]) : undefined
}

/** "Kick_Take_3" → "Kick": a file's name (no extension) without the take number at its end. */
export function withoutTakeNumber(base: string): string {
  return base.replace(/(?:^|[_\s-]+)take[_\s-]?\d+$/i, '')
}
