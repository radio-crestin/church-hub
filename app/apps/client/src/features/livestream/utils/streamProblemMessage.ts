import type { TFunction } from 'i18next'

import type { StreamProblem } from '../types'

/** What keeps the stream from running and what to do about it, in a sentence or two. */
export function streamProblemMessage(
  { device, reason, name, usedBy }: StreamProblem,
  t: TFunction<'livestream'>,
): string {
  if (usedBy === 'OBS') return t(`problem.${device}.usedByObs`, { name })
  if (reason === 'missing' && !name) return t(`problem.${device}.chosenMissing`)
  return t(`problem.${device}.${reason}`, { name })
}
