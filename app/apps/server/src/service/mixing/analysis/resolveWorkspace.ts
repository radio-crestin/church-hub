import { earlierRoomWorkspace } from './earlierRoomWorkspace'
import type { Workspace, WorkspaceKind } from './types'
import { workspaceDir } from './workspaceDir'
import { MixingInputError } from '../console/mixingErrors'
import { listSavedConsoles } from '../consoles/listSavedConsoles'
import { findRoom } from '../rooms/findRoom'
import { requireRoom } from '../rooms/requireRoom'
import { getActiveConsole } from '../tools/getActiveConsole'

/**
 * The workspace of a console (a saved console's id, default the chosen one)
 * or a room (its id, default the active console's room; a room workspace
 * made before rooms were real stays reachable by its id). Never connects the
 * console.
 */
export function resolveWorkspace(
  kind: WorkspaceKind,
  given?: string,
): Workspace {
  if (kind === 'room') {
    const earlier =
      given && !findRoom(given) ? earlierRoomWorkspace(given) : null
    if (given && earlier) return { kind, id: given, name: given, dir: earlier }
    const room = requireRoom(given)
    return {
      kind,
      id: room.id,
      name: room.name,
      dir: workspaceDir('room', room.id),
    }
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
