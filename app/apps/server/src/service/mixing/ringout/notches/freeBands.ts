import type { EqBand, OutputEq } from './types'

/** A band doing nothing: no gain, not a cut (with the EQ off, every band). */
const isIdle = (band: EqBand, eqOn: boolean) =>
  !eqOn ||
  (band.type !== 'LCut' && band.type !== 'HCut' && Math.abs(band.gainDb) < 0.25)

/** Bands a notch may take: idle ones, the middle ones first (the outer ones are often shelves). */
export function freeBands(eq: OutputEq, taken: number[]): number[] {
  const outer = (band: number) =>
    band === 1 || band === eq.bands.length ? 1 : 0
  return eq.bands
    .filter((b) => !taken.includes(b.band) && isIdle(b, eq.on))
    .map((b) => b.band)
    .sort((a, b) => outer(a) - outer(b) || a - b)
}
