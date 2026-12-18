import { deleteCaptureSetup } from './deleteCaptureSetup'
import { getCaptureSetup } from './getCaptureSetup'

/**
 * Deletes a setup. One whose console input is still configured says which
 * change sets put it back (osc_undo_change), since its restore goes with it.
 */
export function removeCaptureSetup(idOrName: string): {
  removed: string
  warning?: string
} {
  const setup = getCaptureSetup(idOrName)
  deleteCaptureSetup(setup.id)
  const groups = setup.mixer?.changeGroups ?? []
  return {
    removed: setup.id,
    ...(groups.length > 0 && {
      warning: `Its console input was still configured: put it back with osc_undo_change, groupId ${[...groups].reverse().join(', then ')}.`,
    }),
  }
}
