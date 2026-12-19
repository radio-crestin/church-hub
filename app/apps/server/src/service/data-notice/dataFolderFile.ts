import { dirname, join } from 'node:path'

import { getDatabasePath } from '../../utils/paths'

/**
 * A file of this computer's own next to the database, read before it opens
 * and never synced (like lan-access.json).
 */
export function dataFolderFile(name: string): string {
  return join(dirname(getDatabasePath()), name)
}
