import type { TFunction } from 'i18next'

import type { MixChange } from '../types'

/** Why a change wasn't made, in words: the preacher's channel, the main mix, too big a jump… */
export function skipText(change: MixChange, t: TFunction): string {
  const reason =
    change.skipReason === 'protected' && change.change.target.kind === 'channel'
      ? 'preacher'
      : change.skipReason
  // An older log may hold a reason that no longer exists.
  return t([`mixing:changes.skipped.${reason}`, 'mixing:changes.skipped.other'])
}
