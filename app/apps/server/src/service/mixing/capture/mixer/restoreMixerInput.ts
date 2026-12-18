import { requireSetupConsole } from './requireSetupConsole'
import { getAppliedGroup } from '../../changes/log/getAppliedGroup'
import type { UndoOptions } from '../../changes/undo/types'
import { undoChanges } from '../../changes/undo/undoChanges'
import { getCaptureSetup } from '../getCaptureSetup'
import { upsertCaptureSetup } from '../upsertCaptureSetup'

/**
 * Puts back what capture_configure_mixer_input changed: its change sets'
 * changes not undone yet, undone as one through the change log, so each
 * parameter gets the value it had before the first configure. A parameter
 * someone moved since is refused unless forced; the setup keeps the rest to
 * restore until all is back.
 */
export async function restoreMixerInput(setupId: string, options: UndoOptions) {
  const setup = getCaptureSetup(setupId)
  const groups = setup.mixer?.changeGroups ?? []
  if (!setup.mixer || groups.length === 0) {
    return {
      restored: 0,
      note: 'Nothing to restore: the setup changed nothing on the console.',
    }
  }
  requireSetupConsole(setup.mixer)
  const open = groups
    .flatMap((groupId) => getAppliedGroup(groupId))
    .filter((change) => change.undoneBy === null)
  const result =
    open.length > 0
      ? await undoChanges(open, options)
      : { undone: [], refused: [], failed: null }
  const done = result.refused.length === 0 && result.failed === null
  if (done) {
    const { changeGroups: _, configuredAt: __, ...mixer } = setup.mixer
    upsertCaptureSetup({ ...setup, mixer, updatedAt: new Date().toISOString() })
  }
  return {
    restored: result.undone.length,
    ...result,
    ...(!done && {
      next: 'Some values were not put back: `refused` changed_since means someone moved them since (force: true puts them back anyway, only when the user agrees); `failed` is one the console refused.',
    }),
  }
}
