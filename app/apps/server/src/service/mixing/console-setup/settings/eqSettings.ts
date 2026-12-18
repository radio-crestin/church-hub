import type { Put } from './put'
import type { EqBandPlan } from '../types'

/** Planned bands get their filter; the others go flat (0 dB) so no old boost survives, except the bands kept as they are. */
export function eqSettings(
  strip: string,
  bands: EqBandPlan[],
  set: Put,
  keep: number[] = [],
): void {
  set(`${strip}/eq/on`, 'ON')
  for (let n = 1; n <= 4; n++) {
    if (keep.includes(n)) continue
    const planned = bands.find((b) => b.band === n)
    if (!planned) {
      set(`${strip}/eq/${n}/g`, 0)
      continue
    }
    set(`${strip}/eq/${n}/type`, planned.type)
    set(`${strip}/eq/${n}/f`, planned.hz)
    set(`${strip}/eq/${n}/g`, planned.gainDb)
    set(`${strip}/eq/${n}/q`, planned.q)
  }
}
