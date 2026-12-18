import { type Alignment, CM_PER_MS, RELIABLE_CORRELATION } from './types'

/** In words: which of the two to delay, by how much, and whether to flip one. */
export function adviseAlignment(
  result: Alignment,
  nameA: string,
  nameB: string,
): string {
  const parts: string[] = []
  if (result.correlation < RELIABLE_CORRELATION) {
    parts.push(
      `The two hardly match (${result.correlation}): pick a section where only this source plays, or they hear different things.`,
    )
  }
  const ms = Math.abs(result.delayMs)
  if (ms >= 0.1) {
    const [early, late] = result.delayMs > 0 ? [nameA, nameB] : [nameB, nameA]
    parts.push(
      `${late} arrives ${ms} ms after ${early}: delay ${early} by ${ms} ms (about ${Math.round(ms * CM_PER_MS)} cm of air).`,
    )
  } else {
    parts.push('They arrive together.')
  }
  parts.push(
    result.inverted
      ? `Opposite polarity: flip one of them (e.g. ${nameB}).`
      : 'Same polarity: leave both as they are.',
  )
  return parts.join(' ')
}
