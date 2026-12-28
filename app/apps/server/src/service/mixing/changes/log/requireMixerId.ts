import { MixingInputError } from '../../console/mixingErrors'
import { listSavedConsoles } from '../../consoles/listSavedConsoles'
import { readVirtualMixers } from '../../mixers/virtual/store/readVirtualMixers'

/** A mixer the change log knows by id: a saved console's or a virtual mixer's. */
export function requireMixerId(deviceId: string): string {
  const ids = [
    ...listSavedConsoles().map((saved) => saved.id),
    ...readVirtualMixers().mixers.map((saved) => saved.id),
  ]
  if (ids.includes(deviceId)) return deviceId
  throw new MixingInputError(
    `No mixer ${deviceId}: pass a saved console's or a virtual mixer's id (list_mixers): ${ids.join(', ')}`,
  )
}
