import { round } from './round'

/** "5 kHz", "12 kHz", "80 Hz". */
export function hzText(hz: number): string {
  return hz >= 1000
    ? `${round(hz / 1000, hz >= 10000 ? 0 : 1)} kHz`
    : `${Math.round(hz)} Hz`
}
