import { deleteEquipmentProfileRow } from './deleteEquipmentProfileRow'
import { findKnownEquipment } from './findKnownEquipment'
import { getProfile } from './getProfile'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/** Deletes a saved profile; a built-in model's saved copy goes back to the built-in values. */
export function removeProfile(idOrName: string): {
  removed: string
  builtInRestored: boolean
} {
  const profile = getProfile(idOrName)
  if (profile.builtIn) {
    throw new MixingInputError(
      `${profile.name} is a built-in model: it cannot be removed`,
    )
  }
  deleteEquipmentProfileRow(profile.id)
  emitMixingEvent({ type: 'equipment' })
  return {
    removed: profile.id,
    builtInRestored: Boolean(findKnownEquipment(profile.id, profile.kind)),
  }
}
