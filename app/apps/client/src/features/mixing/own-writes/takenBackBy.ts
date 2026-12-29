import type { OwnWrite } from './ownWrites'
import { fetchMixChanges } from '../service/fetchMixChanges'
import type { MixChange } from '../types'
import { isBackward } from '../utils/isBackward'
import { isUndoable } from '../utils/isUndoable'
import { type UndoRedoScope, undoRedoTargets } from '../utils/undoRedoTargets'

export type HistoryWay = 'undo' | 'redo'

/** The group to take back; or nothing, and why. */
export type TakenBack =
  | { groupId: string }
  /** `late`: the last change is still on its way. `failed`: it was refused. `notUndoable`: what was there before isn't known. */
  | { nothing: 'late' | 'failed' | 'notUndoable' }
  /** Something else changed meanwhile: `next` is what the button takes back now. */
  | { nothing: 'overtaken'; next: MixChange | null }

/** The longest Undo waits for a change made just before it. */
const WAIT_MS = 15_000

const waited = (ms: number) =>
  new Promise<'late'>((resolve) => setTimeout(resolve, ms, 'late'))

/** The newest change these writes made: not an undo, nor undone since. */
const newestMade = (changes: MixChange[], groups: Set<string>) =>
  changes.find(
    (change) =>
      groups.has(change.groupId) &&
      change.status === 'applied' &&
      change.resetOf === null &&
      change.undoneBy === null &&
      !isBackward(change, changes),
  )

/**
 * What Undo or Redo takes back when pressed before the change log on screen
 * shows this page's last changes (`unread`): it waits for them and reads the
 * log again, then takes the last one made here. When they changed nothing, it
 * is what the button named (`named`), unless something else came in between:
 * never an older change than the person means.
 */
export async function takenBackBy(
  way: HistoryWay,
  named: MixChange | null,
  unread: OwnWrite[],
  scope: UndoRedoScope,
): Promise<TakenBack> {
  const ended = await Promise.race([
    Promise.all(unread.map((write) => write.ended)),
    waited(WAIT_MS),
  ])
  if (ended === 'late') return { nothing: 'late' }
  if (unread.at(-1)?.failed) return { nothing: 'failed' }

  const groups = new Set(unread.flatMap((write) => write.groups))
  const { changes } = await fetchMixChanges({})
  if (way === 'undo') {
    const made = newestMade(changes, groups)
    if (made) {
      return isUndoable(made)
        ? { groupId: made.groupId }
        : { nothing: 'notUndoable' }
    }
    const logged = changes.filter((change) => groups.has(change.groupId))
    // Held back by the mixer's own safety: it changed nothing.
    if (logged.some((change) => change.status === 'skipped'))
      return { nothing: 'failed' }
  }
  const next = undoRedoTargets(changes, scope)[way]
  const isMeant =
    next && (groups.has(next.groupId) || next.groupId === named?.groupId)
  return isMeant ? { groupId: next.groupId } : { nothing: 'overtaken', next }
}
