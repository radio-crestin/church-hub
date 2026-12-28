import { readVirtualMixers } from './store/readVirtualMixers'
import type { VirtualMixerSaved } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/** A virtual mixer by its id; refused, with the ids there are, when there is none. */
export function findVirtualMixer(id: string): VirtualMixerSaved {
  const { mixers } = readVirtualMixers()
  const found = mixers.find((mixer) => mixer.id === id)
  if (found) return found
  const ids = mixers.map((mixer) => mixer.id).join(', ') || 'none is left'
  throw new MixingInputError(`No virtual mixer "${id}" (list_mixers: ${ids})`)
}
