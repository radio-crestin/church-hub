import {
  addSavedConsole,
  type NewMixer,
} from '../../../service/addSavedConsole'
import { fetchSavedConsoles } from '../../../service/fetchSavedConsoles'

/**
 * Adds a mixer to the list and says whether to connect it: only when that
 * takes nothing away (no mixer is in use, or a real one is added while a demo
 * is). A real mixer in use stays the one in use.
 */
export async function addMixerToList(mixer: NewMixer) {
  const { consoles } = await fetchSavedConsoles()
  const inUse = consoles.find((c) => c.active)
  const saved = await addSavedConsole(mixer)
  return {
    saved,
    connects:
      !inUse || (inUse.kind === 'practice' && saved.kind !== 'practice'),
  }
}
