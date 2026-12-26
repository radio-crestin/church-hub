import { getSyncVersions } from './syncVersionsStore'
import type { EntityVersion } from './types'
import type { SyncEntityType } from '../../../db/schema'
import type { ApplyOp } from '../types'

/**
 * The church's rows this device holds that its user may no longer read:
 * not in `readable`, all they may read now. Each leaves the device without
 * a word in the updates feed. One edited here stays (`dirtyKeys`) until the
 * sync service says whether its author may still write it.
 */
export function withdrawnRows(
  readable: ReadonlyMap<string, EntityVersion>,
  dirtyKeys: ReadonlySet<string>,
): ApplyOp[] {
  return [...getSyncVersions()]
    .filter(
      ([key, { deleted }]) =>
        !deleted && !readable.has(key) && !dirtyKeys.has(key),
    )
    .map(([key]) => {
      const separator = key.indexOf(':')
      return {
        entityType: key.slice(0, separator) as SyncEntityType,
        op: 'delete',
        uuid: key.slice(separator + 1),
        changeKind: 'removed',
        title: '',
        silent: true,
      }
    })
}
