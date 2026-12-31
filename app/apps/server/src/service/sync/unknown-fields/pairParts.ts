import { type Fields, type PartsField, partsOf, type Shape } from './shapes'
import { withoutUnknown } from './withoutUnknown'
import { placeInBase } from '../join-edits/placeInBase'

/** The known fields some part of both lists has: what the two compare by. */
function sharedFields(shape: Shape, a: Fields[], b: Fields[]): string[] {
  const has = (parts: Fields[], name: string) =>
    parts.some((part) => part[name] !== undefined)
  return Object.keys(shape).filter(
    (name) => name !== 'sortOrder' && has(a, name) && has(b, name),
  )
}

/**
 * For each of `parts`, the same part in another copy of the list (`others`),
 * or undefined: the one that says the same, else the one of the same name,
 * else the one that stood at its place (placeInBase), never one of another
 * kind.
 */
export function pairParts(
  field: PartsField,
  parts: Fields[],
  others: Fields[],
): (Fields | undefined)[] {
  const { list, parts: shape } = field
  if (!list) return parts.map((_, at) => others[at])
  const shared = sharedFields(shape, parts, others)
  const comparable = (part: Fields): Fields =>
    Object.fromEntries(
      shared.map((name) => {
        const nested = partsOf(shape[name])
        const value = part[name]
        return [
          name,
          nested && Array.isArray(value)
            ? value.map((inner) => withoutUnknown(nested.parts, inner))
            : value,
        ]
      }),
    )
  const placed = placeInBase(
    parts.map(comparable),
    others.map(comparable),
    list.nameOf,
  )
  return placed.map(({ id }, at) => {
    const place = /^base:(\d+)$/.exec(id)?.[1]
    const other = place === undefined ? undefined : others[Number(place)]
    const isSameKind = (list.kind ?? []).every(
      (name) => parts[at]?.[name] === other?.[name],
    )
    return isSameKind ? other : undefined
  })
}
