import type { MixerValue } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { restoreSavedConsole } from '../../consoles/restoreSavedConsole'
import type { SavedConsole } from '../../consoles/types'
import { removeConsole } from '../../tools/removeConsole'
import { updateConsole } from '../../tools/updateConsole'
import type { ConsoleAddress } from '../../types'

/** Changes a saved console itself: '' clears a setting, and as `saved` removes the console (disconnecting it first). */
export async function writeConsoleValue({
  target: { id },
  param,
  value,
}: MixerValue): Promise<void> {
  const text = String(value)
  switch (param) {
    case 'saved':
      if (text) restoreSavedConsole(JSON.parse(text) as SavedConsole)
      else await removeConsole(id)
      return
    case 'name':
      await updateConsole(id, { name: text })
      return
    case 'roomId':
      await updateConsole(id, { roomId: text || undefined })
      return
    case 'soloLoop':
      await updateConsole(id, { soloLoop: text ? JSON.parse(text) : null })
      return
    case 'address':
      await updateConsole(id, JSON.parse(text) as ConsoleAddress)
      return
    default:
      throw new MixingInputError(`A console has no "${param}" to set`)
  }
}
