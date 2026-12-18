import type { Workspace, WorkspaceKind } from './types'
import { workspaceDir } from './workspaceDir'
import { MixingInputError } from '../console/mixingErrors'
import { listSavedConsoles } from '../consoles/listSavedConsoles'
import { getActiveConsole } from '../tools/getActiveConsole'

/**
 * The workspace of a console (a saved console's id, default the chosen one)
 * or a room (its id: Church Hub has no rooms of its own yet, so one must be
 * given). Never connects the console.
 */
export function resolveWorkspace(
  kind: WorkspaceKind,
  given?: string,
): Workspace {
  if (kind === 'room') {
    if (!given) {
      throw new MixingInputError(
        'Church Hub has no rooms yet: pass roomId to name one',
      )
    }
    return { kind, id: given, name: given, dir: workspaceDir('room', given) }
  }
  const saved = given
    ? listSavedConsoles().find((c) => c.id === given)
    : getActiveConsole().console
  const id = saved?.id ?? given
  if (!id) {
    throw new MixingInputError(
      'No console chosen: pass deviceId (a console id from osc_list_devices)',
    )
  }
  const name = saved?.name ?? id
  return { kind, id, name, dir: workspaceDir('mixer', id, name) }
}
