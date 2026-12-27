import type { TFunction } from 'i18next'

import type { BroadcastStatus } from '../types'

/** Why a mix that is switched on makes no sound: it stopped by itself, or it waits for its inputs. */
export const stoppedText = (
  status: BroadcastStatus | undefined,
  t: TFunction,
): string =>
  status?.problem
    ? t(`mixing:broadcast.problem.${status.problem}`)
    : t('mixing:broadcast.place.stopped')
