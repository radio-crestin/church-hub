/**
 * Response header of a Mixing write: the change groups it logged, oldest
 * first (`groupId` in GET /api/mixing/changes). By it a page knows its own
 * last change, which Undo takes back before the log is read again.
 */
export const CHANGE_GROUPS_HEADER = 'X-Church-Hub-Change-Groups'

/** As many as a header safely holds: a restore logs one, a setup a few. */
const MAX_GROUPS = 20

/** The header's value: the last groups. */
export const namedGroups = (groups: string[]) =>
  groups.slice(-MAX_GROUPS).join(',')
