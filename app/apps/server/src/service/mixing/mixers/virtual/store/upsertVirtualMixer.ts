import { readVirtualMixers } from './readVirtualMixers'
import { writeVirtualMixers } from './writeVirtualMixers'
import type { VirtualMixerSaved } from '../types'

/** Adds a virtual mixer at the end of the list, or saves the one with its id anew. The first one plays. */
export function upsertVirtualMixer(mixer: VirtualMixerSaved): void {
  const { mixers, playing } = readVirtualMixers()
  const index = mixers.findIndex(({ id }) => id === mixer.id)
  writeVirtualMixers({
    mixers:
      index < 0
        ? [...mixers, mixer]
        : mixers.map((saved, i) => (i === index ? mixer : saved)),
    playing: playing ?? mixer.id,
  })
}
