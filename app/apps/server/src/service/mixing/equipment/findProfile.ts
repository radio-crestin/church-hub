import { builtInProfile } from './builtInProfile'
import { findKnownEquipment } from './findKnownEquipment'
import { findSavedProfile } from './findSavedProfile'
import type { EquipmentKind, EquipmentProfile } from './types'
import { slugify } from '../slugify'

/** A profile by id or name: a saved one (a built-in model's saved copy wins), else a built-in model; null when neither. */
export function findProfile(
  idOrName: string,
  kind?: EquipmentKind,
): EquipmentProfile | null {
  const known = findKnownEquipment(idOrName, kind)
  const profile =
    findSavedProfile(slugify(known?.name ?? idOrName)) ??
    (known ? builtInProfile(known) : null)
  return profile && (!kind || profile.kind === kind) ? profile : null
}
