import { connectMixer } from './connectMixer'
import { getActiveConsole } from './getActiveConsole'
import { findSavedConsole } from '../consoles/findSavedConsole'
import { sameAddress } from '../consoles/sameAddress'
import type { SavedConsole } from '../consoles/types'
import { upsertSavedConsole } from '../consoles/upsertSavedConsole'

/**
 * Renames a saved console or changes its address. The chosen console moved
 * to a new address connects there, now and at every start. AI Mixing:
 * device_update.
 */
export async function updateConsole(
  id: string,
  edit: Partial<Omit<SavedConsole, 'id'>>,
): Promise<SavedConsole> {
  const was = findSavedConsole(id)
  const wasChosen = getActiveConsole().console?.id === id
  const saved = upsertSavedConsole({ ...was, ...edit, id })
  if (wasChosen && !sameAddress(was, saved)) await connectMixer({ id })
  return saved
}
