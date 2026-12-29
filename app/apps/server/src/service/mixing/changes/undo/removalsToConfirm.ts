import { removesMixer } from './removesMixer'
import type { UndoOptions, UndoRefusal } from './types'
import type { MixChange } from '../types'

/**
 * The changes whose undo would remove a mixer, each with its name, while the person hasn't agreed to it: then nothing
 * of the undo is written. An agent takes back what it made without this: its own rules hold it (undoMixerChanges).
 */
export function removalsToConfirm(
  changes: MixChange[],
  options: UndoOptions,
): UndoRefusal[] {
  if (options.agent || options.confirmRemoval) return []
  return changes.flatMap((change) => {
    const name = removesMixer(change, options)
    return name === null
      ? []
      : [{ changeId: change.id, reason: 'removes_mixer', current: name }]
  })
}
