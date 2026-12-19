import { MixingInputError } from '../../console/mixingErrors'
import { listSavedConsoles } from '../../consoles/listSavedConsoles'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'

/** A mixer the change log knows by id: a saved console's id, or `virtual`. */
export function requireMixerId(deviceId: string): string {
  if (deviceId === VIRTUAL_MIXER_ID) return deviceId
  const ids = listSavedConsoles().map((saved) => saved.id)
  if (ids.includes(deviceId)) return deviceId
  throw new MixingInputError(
    `No mixer ${deviceId}: pass a saved console's id (device_list) or "${VIRTUAL_MIXER_ID}" (${ids.join(', ') || 'no console is saved'})`,
  )
}
