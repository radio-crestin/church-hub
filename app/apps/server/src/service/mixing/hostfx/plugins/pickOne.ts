import { compact } from './compact'

/** One match by id or exact name, else a loose name only one has, else one name that contains it. */
export function pickOne<T>(
  items: T[],
  wanted: string,
  keys: (item: T) => string[],
): T | undefined {
  const lower = wanted.trim().toLowerCase()
  const exact = items.find((item) =>
    keys(item).some((k) => k.toLowerCase() === lower),
  )
  if (exact) return exact
  const loose = compact(wanted)
  if (!loose) return undefined
  const exactLoose = items.filter((item) =>
    keys(item).some((k) => compact(k) === loose),
  )
  if (exactLoose.length === 1) return exactLoose[0]
  const containing = items.filter((item) =>
    keys(item).some((k) => compact(k).includes(loose)),
  )
  return containing.length === 1 ? containing[0] : undefined
}
