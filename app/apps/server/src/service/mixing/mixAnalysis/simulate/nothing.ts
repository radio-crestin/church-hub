import type { Rendered } from './types'

/** A stage that adds no sound and leaves nothing out. */
export function nothing(): Rendered {
  return { ops: [], notSimulated: [] }
}
