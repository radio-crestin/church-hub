import { type Joined, joinFields } from './joinFields'
import { type NameOf, type Placed, placeInBase } from './placeInBase'
import { sameValue } from './sameValue'

/**
 * A list (a song's verses, a program's items) edited on two devices since
 * `base`: what either added is there, what either removed is gone unless
 * the other changed it, an item changed on both has the changes of both
 * (joinFields), and a new order holds. Where the two clash, `shown`'s
 * stands. `T` has no place of its own: its place is its place in the list.
 */
export function joinLists<T extends object>(
  base: T[],
  shown: T[],
  other: T[],
  nameOf: NameOf<T>,
): Joined<T[]> {
  const mine = placeInBase(shown, base, nameOf)
  const theirs = placeInBase(other, base, nameOf)
  const inBase = new Map(base.map((item, at) => [`base:${at}`, item]))
  const inMine = new Map(mine.map(({ id, item }) => [id, item]))
  const inTheirs = new Map(theirs.map(({ id, item }) => [id, item]))

  let conflict = false
  const items = new Map<string, T>()
  for (const id of new Set([...inMine.keys(), ...inTheirs.keys()])) {
    const was = inBase.get(id)
    const [a, b] = [inMine.get(id), inTheirs.get(id)]
    if (a && b) {
      const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])]
      const joined = joinFields(was, a, b, fields as (keyof T)[])
      conflict ||= joined.conflict
      items.set(id, joined.value)
      continue
    }
    const only = (a ?? b) as T
    // Removed on the other side, and not changed on this one.
    if (was && sameValue(was, only)) continue
    items.set(id, only)
  }

  const onBoth = new Set([...inMine.keys()].filter((id) => inTheirs.has(id)))
  const baseOrder = [...inBase.keys()].filter((id) => onBoth.has(id))
  /** The order a side gives the items both had and kept. */
  const orderOf = (placed: Placed<T>[]) =>
    placed.map(({ id }) => id).filter((id) => onBoth.has(id) && inBase.has(id))
  const [mineOrder, theirOrder] = [orderOf(mine), orderOf(theirs)]
  const theirsMoved = !sameValue(theirOrder, baseOrder)
  const mineMoved = !sameValue(mineOrder, baseOrder)
  if (mineMoved && theirsMoved && !sameValue(mineOrder, theirOrder)) {
    conflict = true
  }

  // The side that moved items gives the order; what only the other has goes
  // in after the item it follows there.
  const [first, second] =
    theirsMoved && !mineMoved ? [theirs, mine] : [mine, theirs]
  const order = first.map(({ id }) => id).filter((id) => items.has(id))
  const addedInFirst = new Set(
    order.filter((id) => !inBase.has(id) && !onBoth.has(id)),
  )
  let after: string | null = null
  for (const { id } of second) {
    if (!items.has(id)) continue
    if (!order.includes(id)) {
      let at = after === null ? 0 : order.indexOf(after) + 1
      while (addedInFirst.has(order[at] ?? '')) at++
      order.splice(at, 0, id)
    }
    after = id
  }
  return { value: order.map((id) => items.get(id) as T), conflict }
}
