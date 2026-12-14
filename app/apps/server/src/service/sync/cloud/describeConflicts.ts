import type { ChangeInput } from './types'
import { dirtyKey } from '../mergeLibraries'

interface Conflict {
  type: string
  uuid: string
  version: number
}

/** How many conflicting rows a log line names. */
const NAMED = 5

/**
 * The rows a 409 from the sync service names, each with the version this
 * device based its change on and the one the church has: what a conflict
 * that never clears is about.
 */
export function describeConflicts(
  sent: ChangeInput[],
  conflicts: Conflict[] = [],
): string {
  const based = new Map(
    sent.map((change) => [
      dirtyKey(change.type, change.uuid),
      change.baseVersion,
    ]),
  )
  const named = conflicts.slice(0, NAMED).map(({ type, uuid, version }) => {
    const base = based.get(dirtyKey(type, uuid))
    return `${type}:${uuid} (sent on v${base}, the church has v${version})`
  })
  const more = conflicts.length - named.length
  return `${named.join(', ')}${more > 0 ? ` and ${more} more` : ''}`
}
