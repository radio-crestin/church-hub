import type { MixChange } from '../types'

export interface ChangeGroup {
  groupId: string
  changes: MixChange[]
  /** Moves made on the mixer itself, one after another: shown together, undone one by one. */
  isConsoleRun: boolean
  /** How many settings each effect type change's new effect reset, by its id: counted on it, not listed. */
  resets: Record<number, number>
}

const fromConsole = (change: MixChange) => change.source === 'console'

/**
 * Changes made together (one override switch, one undo) shown as one, newest
 * first; consecutive moves on the mixer itself (a row per knob turn) are
 * gathered too. The settings a new effect reset are counted on its type
 * change, which undoes them with it.
 */
export function groupChanges(changes: MixChange[]): ChangeGroup[] {
  const groups: ChangeGroup[] = []
  const resets: Record<number, number> = {}
  for (const change of changes) {
    if (change.resetOf !== null) {
      resets[change.resetOf] = (resets[change.resetOf] ?? 0) + 1
      continue
    }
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
        resets,
      })
  }
  return groups
}
