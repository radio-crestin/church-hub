import type { InputCheck } from '../../signal/levels/types'

/**
 * The preamp gain that puts the peak at -18 dBFS: the gain now moved by the
 * judged trim, within the preamp's -12…60 dB in half-dB steps. None when the
 * level is fine, or when nothing (or another channel) was heard.
 */
export function suggestGain(
  check: InputCheck,
  gainDb: number,
): number | undefined {
  if (
    check.suggestedTrimDb === undefined ||
    check.verdict === 'ok' ||
    check.verdict === 'no-signal' ||
    check.louderOn !== undefined
  ) {
    return undefined
  }
  const wanted = gainDb + check.suggestedTrimDb
  return Math.round(Math.max(-12, Math.min(60, wanted)) * 2) / 2
}
