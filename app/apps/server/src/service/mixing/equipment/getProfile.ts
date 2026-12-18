import { findProfile } from './findProfile'
import { listSavedProfiles } from './listSavedProfiles'
import type { EquipmentKind, EquipmentProfile, MicProfile } from './types'
import { MixingInputError } from '../console/mixingErrors'

const LABEL = { mic: 'Mic profile', speaker: 'Speaker profile' }

/** A profile by id or name (see findProfile); a MixingInputError naming the saved ones when there is none. */
export function getProfile(idOrName: string, kind: 'mic'): MicProfile
export function getProfile(
  idOrName: string,
  kind?: EquipmentKind,
): EquipmentProfile
export function getProfile(
  idOrName: string,
  kind?: EquipmentKind,
): EquipmentProfile {
  const profile = findProfile(idOrName, kind)
  if (profile) return profile
  const saved =
    listSavedProfiles()
      .filter((p) => !kind || p.kind === kind)
      .map((p) => p.id)
      .join(', ') || 'none'
  throw new MixingInputError(
    `${kind ? LABEL[kind] : 'Equipment profile'} not found: ${idOrName}. Saved: ${saved} (built-in models: equipment_list_profiles)`,
  )
}
