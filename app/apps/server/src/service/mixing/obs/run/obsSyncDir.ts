import { join } from 'node:path'

import { getDataDir } from '../../../../utils/paths'

/** Where the camera sync keeps its state and its last test clips. */
export function obsSyncDir(): string {
  return join(getDataDir(), 'mixing', 'obs-sync')
}
