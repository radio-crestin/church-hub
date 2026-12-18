import type { PolarPattern } from './types'

const PATTERN_WORDS: Array<[RegExp, PolarPattern]> = [
  [/super/i, 'supercardioid'],
  [/hyper/i, 'hypercardioid'],
  [/figure|fig\.?\s*8|bi-?directional/i, 'figure-8'],
  [/shotgun|lobar/i, 'shotgun'],
  [/omni/i, 'omni'],
  [/wide/i, 'wide-cardioid'],
  [/cardioid/i, 'cardioid'],
]

/** A datasheet's pattern words ("Supercardioid", "omnidirectional") as a polar pattern. */
export function parsePatternWords(
  text: string | undefined,
): PolarPattern | undefined {
  if (!text) return undefined
  return PATTERN_WORDS.find(([re]) => re.test(text))?.[1]
}
