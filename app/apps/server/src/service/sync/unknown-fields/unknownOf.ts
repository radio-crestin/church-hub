import { asHeld, type Fields, partsIn, partsOf, type Shape } from './shapes'
import { withoutUnknown } from './withoutUnknown'

/**
 * What this version doesn't know of a row, null when that is nothing: the
 * unknown fields, and of its parts, the whole list where one has some (what
 * tells later which part they are of).
 */
export function unknownOf(shape: Shape, row: Fields): Fields | null {
  const entries: [string, unknown][] = []
  for (const [name, value] of Object.entries(row)) {
    if (!Object.hasOwn(shape, name)) {
      entries.push([name, value])
      continue
    }
    const field = partsOf(shape[name])
    const parts = field && partsIn(field, value)
    if (!field || !parts) continue
    if (parts.every((part) => withoutUnknown(field.parts, part) === part)) {
      continue
    }
    entries.push([
      name,
      asHeld(
        field,
        field.list
          ? parts
          : parts.map((part) => unknownOf(field.parts, part) ?? {}),
      ),
    ])
  }
  return entries.length > 0 ? Object.fromEntries(entries) : null
}
