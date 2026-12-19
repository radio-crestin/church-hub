import { disconnectMixer } from './disconnectMixer'
import { getActiveConsole } from './getActiveConsole'
import { deleteSavedConsole } from '../consoles/deleteSavedConsole'

/** Forgets a saved console, disconnecting it first when it is the chosen one. AI Mixing: osc_remove_device, device_remove. */
export async function removeConsole(id: string): Promise<void> {
  if (getActiveConsole().console?.id === id) await disconnectMixer()
  deleteSavedConsole(id)
}
