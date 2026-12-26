import { join } from 'node:path'

import { analysisPaths } from '../../analysis/analysisPaths'

/** Where the camera sync keeps its state and its last test clips. */
export function obsSyncDir(): string {
  return join(analysisPaths().mixing, 'obs-sync')
}
