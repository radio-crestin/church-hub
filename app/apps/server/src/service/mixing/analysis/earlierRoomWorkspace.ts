import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { analysisPaths } from './analysisPaths'
import { FOLDER, WORKSPACE_ID } from './workspaceDir'

/**
 * The folder of a room workspace made before rooms were real (any id was
 * taken then, e.g. "main-hall"), or null: an existing folder stays
 * reachable by its id, but no new one is made for a room that doesn't exist.
 */
export function earlierRoomWorkspace(id: string): string | null {
  if (!WORKSPACE_ID.test(id) || id.includes('..')) return null
  const dir = join(analysisPaths().workspaces, FOLDER.room, id)
  return existsSync(dir) ? dir : null
}
