import { BUILT_IN_EQUIPMENT } from './builtInEquipment'
import { builtInProfile } from './builtInProfile'
import { listSavedProfiles } from './listSavedProfiles'
import type { EquipmentKind, EquipmentProfile } from './types'
import { slugify } from '../slugify'

/** Every profile: the built-in models (or their saved copies), then the ones people and agents added. */
export function listProfiles(kind?: EquipmentKind): EquipmentProfile[] {
  const saved = listSavedProfiles()
  const builtIns = BUILT_IN_EQUIPMENT.map(
    (known) =>
      saved.find((profile) => profile.id === slugify(known.name)) ??
      builtInProfile(known),
  )
  const added = saved.filter((profile) => !builtIns.includes(profile))
  return [...builtIns, ...added].filter((p) => !kind || p.kind === kind)
}
