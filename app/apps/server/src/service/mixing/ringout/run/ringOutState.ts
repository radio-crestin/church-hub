import { activeRingOut } from './activeRingOut'
import type { RingOutRecord } from './types'

/** A kept ring-out's state: running here, done, undone, or cut short (the server stopped mid-run: undo it to be sure). */
export function ringOutState(
  record: RingOutRecord,
): 'running' | 'done' | 'undone' | 'interrupted' {
  if (activeRingOut()?.record.id === record.id) return 'running'
  if (record.undoneAt !== null) return 'undone'
  return record.finishedAt === null ? 'interrupted' : 'done'
}
