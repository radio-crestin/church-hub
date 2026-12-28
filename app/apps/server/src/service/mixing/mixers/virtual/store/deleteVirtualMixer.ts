import { readVirtualMixers } from './readVirtualMixers'
import { writeVirtualMixers } from './writeVirtualMixers'
import { deleteBroadcast } from '../../../broadcast/store/deleteBroadcast'

/** Forgets a virtual mixer with its mix; the first one left is the one to play. */
export function deleteVirtualMixer(id: string): void {
  const { mixers, playing } = readVirtualMixers()
  const left = mixers.filter((mixer) => mixer.id !== id)
  deleteBroadcast(id)
  writeVirtualMixers({
    mixers: left,
    playing: playing === id ? (left[0]?.id ?? null) : playing,
  })
}
