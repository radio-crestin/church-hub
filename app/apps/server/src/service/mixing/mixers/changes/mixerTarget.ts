import type { MixerTarget } from '../../types'
import type { MixerTag } from '../types'

/** A mixer itself, as the change log names it: by its name then, which outlives it. */
export const mixerTarget = ({ kind, id, name }: MixerTag): MixerTarget => ({
  kind: 'mixer',
  mixer: kind,
  id,
  label: name ?? id,
})
