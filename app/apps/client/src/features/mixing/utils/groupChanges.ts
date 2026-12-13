import type { MixChange } from '../types'

export interface ChangeGroup {
  groupId: string
  changes: MixChange[]
}

/** Consecutive changes of one group (one override switch, one undo) shown together, newest first. */
export function groupChanges(changes: MixChange[]): ChangeGroup[] {
  const groups: ChangeGroup[] = []
  for (const change of changes) {
    const last = groups.at(-1)
    if (last?.groupId === change.groupId) last.changes.push(change)
    else groups.push({ groupId: change.groupId, changes: [change] })
  }
  return groups
}
