import type { ValueScale } from './valueScale'

/** The X32's own starting points for a 4- or 6-band EQ's frequencies. */
const BAND_FREQUENCIES: Record<number, number[]> = {
  4: [200, 500, 2000, 10000],
  6: [80, 200, 630, 2000, 5000, 12000],
}

/**
 * What a double-click resets a parameter to: 0 dB for gains, an EQ band's
 * usual frequency, Q 2, a send off, a high-pass at 80 Hz; otherwise the
 * bottom of its range.
 */
export function paramDefault(
  param: string,
  scale: ValueScale,
  bandCount = 4,
): number {
  const band = /^eq\/(\d)\/(f|q)$/.exec(param)
  if (band?.[2] === 'q') return 2
  if (band) {
    const frequencies = BAND_FREQUENCIES[bandCount] ?? BAND_FREQUENCIES[4]
    return frequencies?.[Number(band[1]) - 1] ?? 1000
  }
  if (param === 'preamp/hpf') return 80
  if (param === 'level') return scale.min
  if (param === 'dyn/ratio' || param.endsWith('/mix')) return scale.max
  return scale.min <= 0 && scale.max >= 0 ? 0 : scale.min
}
