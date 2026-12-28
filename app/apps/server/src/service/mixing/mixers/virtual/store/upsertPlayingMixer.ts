import { readVirtualMixers } from './readVirtualMixers'
import { writeVirtualMixers } from './writeVirtualMixers'

/** The virtual mixer the engine plays from now. */
export function upsertPlayingMixer(id: string): void {
  writeVirtualMixers({ ...readVirtualMixers(), playing: id })
}
