import { parsePatternWords } from './parsePatternWords'
import type { MicProfile, PolarPattern } from './types'

/** The patterns a mic has, from polarPatterns or else its datasheet wording. */
export function micPatterns(
  mic: Pick<MicProfile, 'polarPatterns' | 'pattern'>,
): PolarPattern[] {
  if (mic.polarPatterns?.length) return mic.polarPatterns
  const parsed = parsePatternWords(mic.pattern)
  return parsed ? [parsed] : []
}
