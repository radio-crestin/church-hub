import type { MixChange } from '../types'

export interface ChangeGroup {
  groupId: string
  changes: MixChange[]
  /** Moves made on the mixer itself, one after another: shown together, undone one by one. */
  isConsoleRun: boolean
}

const fromConsole = (change: MixChange) => change.source === 'console'

/**
 * Changes made together (one override switch, one undo) shown as one, newest
 * first; consecutive moves on the mixer itself (a row per knob turn) are
 * gathered too.
 */
export function groupChanges(changes: MixChange[]): ChangeGroup[] {
  const groups: ChangeGroup[] = []
  for (const change of changes) {
    const last = groups.at(-1)
    const joins =
      last &&
      (last.isConsoleRun
        ? fromConsole(change)
        : last.groupId === change.groupId)
    if (last && joins) last.changes.push(change)
    else
      groups.push({
        groupId: change.groupId,
        changes: [change],
        isConsoleRun: fromConsole(change),
      })
  }
  return groups
}
