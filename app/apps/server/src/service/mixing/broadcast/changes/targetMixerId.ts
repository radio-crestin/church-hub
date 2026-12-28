import type { BroadcastValue } from './types'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'

/** The virtual mixer a value is of: a target without one is the ready-made mixer's (broadcastTarget). */
export const targetMixerId = ({
  target,
}: Pick<BroadcastValue, 'target'>): string => target.mixer ?? VIRTUAL_MIXER_ID
