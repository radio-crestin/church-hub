import type { TFunction } from 'i18next'

import type { BroadcastStatus } from '../types'

/** Why a mix that is switched on makes no sound: it is only starting, it stopped by itself, or it waits for its inputs. */
export const stoppedText = (
  { starting, problem }: BroadcastStatus,
  t: TFunction,
): string => {
  if (starting) return t('mixing:broadcast.place.starting')
  return problem
    ? t(`mixing:broadcast.problem.${problem}`)
    : t('mixing:broadcast.place.stopped')
}
