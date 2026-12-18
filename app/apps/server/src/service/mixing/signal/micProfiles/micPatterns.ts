import type { MicProfile, PolarPattern } from './types'

const PATTERN_WORDS: Array<[RegExp, PolarPattern]> = [
  [/super/i, 'supercardioid'],
  [/hyper/i, 'hypercardioid'],
  [/figure|fig\.?\s*8|bi-?directional/i, 'figure-8'],
  [/shotgun|lobar/i, 'shotgun'],
  [/omni/i, 'omni'],
  [/cardioid/i, 'cardioid'],
]

/** The patterns a mic has, from polarPatterns or else its datasheet wording. */
export function micPatterns(
  mic: Pick<MicProfile, 'polarPatterns' | 'pattern'>,
): PolarPattern[] {
  if (mic.polarPatterns?.length) return mic.polarPatterns
  const parsed = PATTERN_WORDS.find(([re]) => re.test(mic.pattern ?? ''))?.[1]
  return parsed ? [parsed] : []
}
