import type { KnownEquipment } from './builtInEquipment'
import type { EquipmentProfile } from './types'
import { slugify } from '../slugify'

/** A built-in model as a profile nobody saved yet: builtIn true, no dates. */
export function builtInProfile(known: KnownEquipment): EquipmentProfile {
  const { aliases: _aliases, ...fields } = known
  return {
    ...fields,
    id: slugify(known.name),
    builtIn: true,
    createdAt: '',
    updatedAt: '',
  } as EquipmentProfile
}
