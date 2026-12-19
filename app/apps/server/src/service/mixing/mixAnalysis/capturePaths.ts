import { dirname, join } from 'node:path'

import { getDatabasePath } from '../../../utils/paths'

/** Where captures live: `mixing/captures` next to the database, like the recordings. */
export function capturesDir(): string {
  return join(dirname(getDatabasePath()), 'mixing', 'captures')
}

export function captureDir(id: string): string {
  return join(capturesDir(), id)
}
