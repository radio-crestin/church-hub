import { asHeld, type Fields, partsIn, partsOf, type Shape } from './shapes'

/**
 * The row with only the fields this version knows, in its parts too: `row`
 * itself when it has no other.
 */
export function withoutUnknown(shape: Shape, row: Fields): Fields {
  let isSame = true
  const entries: [string, unknown][] = []
  for (const [name, value] of Object.entries(row)) {
    if (!Object.hasOwn(shape, name)) {
      isSame = false
      continue
    }
    const field = partsOf(shape[name])
    const parts = field && partsIn(field, value)
    if (!field || !parts) {
      entries.push([name, value])
      continue
    }
    const known = parts.map((part) => withoutUnknown(field.parts, part))
    const isUnchanged = known.every((part, at) => part === parts[at])
    if (!isUnchanged) isSame = false
    entries.push([name, isUnchanged ? value : asHeld(field, known)])
  }
  return isSame ? row : Object.fromEntries(entries)
}
