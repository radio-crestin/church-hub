import type { OwnWrite } from './ownWrites'
import type { ChangePage } from '../types'

/**
 * The own writes, oldest first, since the first one the change log on screen
 * (`shown`, its newest page) may not show yet: on its way, logged since it was
 * asked for, or never answered since. Those made after it count too, read
 * already or not: the last one made is among them. None when it shows all.
 */
export function unreadOwnWrites(
  writes: OwnWrite[],
  shown: ChangePage | undefined,
): OwnWrite[] {
  const listed = new Set(shown?.changes.map((change) => change.groupId))
  const first = writes.findIndex(
    ({ endedAt, groups, failed }) =>
      endedAt === null ||
      (endedAt > (shown?.readAt ?? -1) &&
        (failed === 'unanswered' ||
          groups.some((group) => !listed.has(group)))),
  )
  return first === -1 ? [] : writes.slice(first)
}
