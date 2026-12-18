import { BUILT_IN_EQUIPMENT, type KnownEquipment } from './builtInEquipment'
import type { EquipmentKind } from './types'
import { slugify } from '../slugify'

/** A built-in model by its name, an alias ("sm58", "beta 58") or its profile id ("shure-sm58"). */
export function findKnownEquipment(
  name: string,
  kind?: EquipmentKind,
): KnownEquipment | undefined {
  const key = name.trim().toLowerCase()
  const id = slugify(key)
  return BUILT_IN_EQUIPMENT.find(
    (known) =>
      (!kind || known.kind === kind) &&
      (known.aliases.includes(key) ||
        known.name.toLowerCase() === key ||
        slugify(known.name) === id ||
        known.aliases.some((alias) => slugify(alias) === id)),
  )
}
