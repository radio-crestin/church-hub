import { pairParts } from './pairParts'
import { asHeld, type Fields, partsIn, partsOf, type Shape } from './shapes'

/**
 * The row with each field it leaves out as `from`, another copy of it, has
 * it; its parts too, each from the same part there. A field that is there,
 * empty (null) too, stays as it is: a version of the app writes every field
 * it knows. `row` itself when nothing is missing.
 */
export function fillIn(shape: Shape, row: Fields, from: Fields): Fields {
  const added: [string, unknown][] = []
  for (const [name, theirs] of Object.entries(from)) {
    if (theirs === undefined) continue
    const known = Object.hasOwn(shape, name) ? shape[name] : undefined
    if (known === 'own') continue
    const mine = Object.hasOwn(row, name) ? row[name] : undefined
    if (mine === undefined) {
      added.push([name, theirs])
      continue
    }
    const field = partsOf(known)
    const parts = field && partsIn(field, mine)
    const others = field && partsIn(field, theirs)
    if (!field || !parts || !others || others.length === 0) continue
    const pairs = isWhole(field.parts, parts, others)
      ? null
      : pairParts(field, parts, others)
    const filled = pairs
      ? parts.map((part, at) => {
          const other = pairs[at]
          return other ? fillIn(field.parts, part, other) : part
        })
      : parts
    if (filled.some((part, at) => part !== parts[at])) {
      added.push([name, asHeld(field, filled)])
    }
  }
  return added.length > 0
    ? Object.fromEntries([...Object.entries(row), ...added])
    : row
}

/** Whether no part of `others` has a field one of `parts` leaves out. */
function isWhole(shape: Shape, parts: Fields[], others: Fields[]): boolean {
  const theirs = new Set<string>()
  for (const other of others) {
    for (const [name, value] of Object.entries(other)) {
      if (value === undefined) continue
      // Its own parts may miss something: looked at one by one.
      const field = Object.hasOwn(shape, name) ? shape[name] : undefined
      if (partsOf(field) && Array.isArray(value) && value.length > 0) {
        return false
      }
      theirs.add(name)
    }
  }
  return parts.every((part) =>
    [...theirs].every(
      (name) => Object.hasOwn(part, name) && part[name] !== undefined,
    ),
  )
}
