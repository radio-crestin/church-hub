import { valueKey } from './sameValue'

/** An item of an edited list, and which item it is on every device. */
export interface Placed<T> {
  id: string
  item: T
}

/** What names an item (the song it plays), or null when only its place does. */
export type NameOf<T> = (item: T) => string | null

/**
 * Which item of `base` each item of an edited list is: the same one; else
 * one of the same name (the song's), changed; else the one that stood at
 * its place (a verse whose text was edited). An item of none of these was
 * added: its id is its own (`added:` and what it is), so the same item
 * added on two devices is one.
 */
export function placeInBase<T>(
  list: T[],
  base: T[],
  nameOf: NameOf<T>,
): Placed<T>[] {
  const taken = new Set<number>()
  const places: (number | null)[] = list.map(() => null)
  const pairBy = (keyOf: (item: T) => string | null) => {
    const free = new Map<string, number[]>()
    base.forEach((item, at) => {
      const key = taken.has(at) ? null : keyOf(item)
      if (key !== null) free.set(key, [...(free.get(key) ?? []), at])
    })
    list.forEach((item, at) => {
      if (places[at] !== null) return
      const key = keyOf(item)
      const found = key === null ? undefined : free.get(key)?.shift()
      if (found === undefined) return
      places[at] = found
      taken.add(found)
    })
  }
  pairBy(valueKey)
  pairBy(nameOf)
  list.forEach((item, at) => {
    if (places[at] !== null || nameOf(item) !== null) return
    const before = at === 0 ? -1 : places[at - 1]
    if (before == null) return
    const stood = before + 1
    const was = base[stood]
    if (was === undefined || taken.has(stood) || nameOf(was) !== null) return
    places[at] = stood
    taken.add(stood)
  })

  const times = new Map<string, number>()
  return list.map((item, at) => {
    const place = places[at]
    if (place !== null) return { id: `base:${place}`, item }
    const key = nameOf(item) ?? valueKey(item)
    const time = (times.get(key) ?? 0) + 1
    times.set(key, time)
    return { id: `added:${key}:${time}`, item }
  })
}
