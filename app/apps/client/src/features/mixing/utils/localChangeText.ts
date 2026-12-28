import type { TFunction } from 'i18next'

import {
  type BroadcastChangeText,
  broadcastChangeText,
} from '../broadcast/utils/broadcastChangeText'
import { mixerChangeText } from '../mixers/utils/mixerChangeText'
import type { MixParamValue, MixTarget } from '../types'

/** A change this computer keeps itself (a virtual mixer's sound, a mixer's own settings) in words; null for a console's. */
export function localChangeText(
  target: MixTarget,
  param: string,
  before: MixParamValue | null,
  after: MixParamValue | null,
  t: TFunction,
): BroadcastChangeText | null {
  if (target.kind === 'broadcast')
    return broadcastChangeText(param, before, after, t)
  if (target.kind === 'mixer')
    return mixerChangeText(target, param, before, after, t)
  return null
}
