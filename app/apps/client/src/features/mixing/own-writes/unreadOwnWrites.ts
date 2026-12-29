import type { OwnWrite } from './ownWrites'
import type { ChangePage } from '../types'

/** The own writes the change log on screen (`shown`, its newest page) may not show yet: on their way, or logged since it was asked for. */
export function unreadOwnWrites(
  writes: OwnWrite[],
  shown: ChangePage | undefined,
): OwnWrite[] {
  const listed = new Set(shown?.changes.map((change) => change.groupId))
  return writes.filter(
    ({ endedAt, groups }) =>
      endedAt === null ||
      (endedAt > (shown?.readAt ?? -1) &&
        groups.some((group) => !listed.has(group))),
  )
}
