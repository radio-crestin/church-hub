import type { TapPoint } from './types'

const POINTS: Record<string, TapPoint> = {
  AIN: 'socket',
  IN: 'input',
  PREEQ: 'pre-eq',
  POSTEQ: 'post-eq',
  PRE: 'pre-fader',
  POST: 'post-fader',
}

/** The point an X Air send tap takes a channel at; `+M` (muted with the channel) taps at the same point. */
export function tapPoint(tap: string): TapPoint {
  return POINTS[tap.replace(/\+M$/, '')] ?? 'unknown'
}
