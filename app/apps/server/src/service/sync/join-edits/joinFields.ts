import { sameValue } from './sameValue'

export interface Joined<T> {
  value: T
  /** Both sides changed the same part, and differently: `shown`'s is there. */
  conflict: boolean
}

/**
 * One row's or item's fields edited on two devices since `base`: each
 * field as the device that changed it left it. Changed on both, `shown`'s
 * stands. A field a side leaves out (an older version of the app) is one
 * it didn't change.
 */
export function joinFields<T extends object>(
  base: T | undefined,
  shown: T,
  other: T,
  fields: readonly (keyof T)[],
): Joined<Pick<T, keyof T>> {
  const value = { ...shown }
  let conflict = false
  for (const field of fields) {
    const theirs = other[field]
    if (theirs === undefined || sameValue(shown[field], theirs)) continue
    if (shown[field] === undefined || sameValue(shown[field], base?.[field])) {
      value[field] = theirs
    } else if (!sameValue(theirs, base?.[field])) {
      conflict = true
    }
  }
  return { value, conflict }
}
