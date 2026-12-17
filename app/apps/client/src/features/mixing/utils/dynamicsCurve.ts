/** A compressor's or expander's output level for an input level, in dB (dyn/mode COMP or EXP). */
export function compressorOutput(
  input: number,
  {
    threshold,
    ratio,
    knee,
    expander,
  }: {
    threshold: number
    ratio: number
    /** The console's knee, 0-5: each step widens it by 2 dB. */
    knee: number
    expander: boolean
  },
): number {
  const width = knee * 2
  const over = input - threshold
  if (expander) {
    if (over >= 0) return input
    return threshold + over * ratio
  }
  if (width > 0 && Math.abs(over) <= width / 2) {
    const into = over + width / 2
    return input + ((1 / ratio - 1) * into * into) / (2 * width)
  }
  return over > 0 ? threshold + over / ratio : input
}

/** The ratio a compressor's ratio choice stands for ("4.0" → 4). */
export function ratioValue(choice: string | null): number {
  const value = Number(choice)
  return Number.isFinite(value) && value >= 1 ? value : 1
}

/** A gate's output for an input level (gate/mode EXP2-4, GATE, DUCK), down by at most `range` dB. */
export function gateOutput(
  input: number,
  {
    threshold,
    range,
    mode,
  }: { threshold: number; range: number; mode: string },
): number {
  if (mode === 'DUCK') return input >= threshold ? input - range : input
  if (input >= threshold) return input
  const expander = /^EXP(\d)$/.exec(mode)
  const ratio = expander ? Number(expander[1]) : Number.POSITIVE_INFINITY
  const expanded = threshold + (input - threshold) * ratio
  return Math.max(expanded, input - range)
}
