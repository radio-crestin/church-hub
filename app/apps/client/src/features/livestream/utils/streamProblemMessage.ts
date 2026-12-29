import type { TFunction } from 'i18next'

import type { CaptureProblem } from '../types'

/** What keeps the camera's stream from running and what to do about it, in a sentence or two. */
export function streamProblemMessage(
  { device, reason, name, usedBy }: CaptureProblem,
  t: TFunction<'livestream'>,
): string {
  if (usedBy === 'OBS') return t('problem.camera.usedByObs', { name })
  if (reason === 'missing' && !name) return t(`problem.${device}.chosenMissing`)
  return t(`problem.${device}.${reason}`, { name })
}
