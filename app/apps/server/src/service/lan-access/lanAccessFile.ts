import { dirname, join } from 'node:path'

import { getDatabasePath } from '../../utils/paths'

/**
 * Where this computer keeps whether devices on its network may reach it: a
 * file next to the database, read before the database opens (the first
 * listener binds before it) and never synced, since the operating system's
 * permission it stands for belongs to this machine.
 */
export function lanAccessFile(): string {
  return join(dirname(getDatabasePath()), 'lan-access.json')
}
