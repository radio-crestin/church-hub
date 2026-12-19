import { colorRgb } from './colorRgb'

/** Steps from the quietest to the loudest level a ramp has. */
export const RAMP_STEPS = 256

/** A token colour and where on the ramp it sits, 0 (silence) to 1 (loudest). */
export type RampStop = [color: string, at: number]

/**
 * A colour per level step, blended through `stops` (quietest first, the
 * first at 0 and the last at 1): RGB triples, `RAMP_STEPS` of them.
 */
export function levelRamp(stops: RampStop[]): Uint8ClampedArray {
  const rgb = stops.map(([color]) => colorRgb(color))
  const ramp = new Uint8ClampedArray(RAMP_STEPS * 3)
  for (let step = 0; step < RAMP_STEPS; step++) {
    const level = step / (RAMP_STEPS - 1)
    const high = Math.max(
      1,
      stops.findIndex(([, at]) => at >= level),
    )
    const [, from] = stops[high - 1]!
    const [, to] = stops[high]!
    const part = to > from ? (level - from) / (to - from) : 1
    for (let c = 0; c < 3; c++) {
      const low = rgb[high - 1]![c]!
      ramp[step * 3 + c] = low + (rgb[high]![c]! - low) * part
    }
  }
  return ramp
}
