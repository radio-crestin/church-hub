import { rmSync } from 'node:fs'
import { dirname } from 'node:path'

import { sourceCacheFile } from './sourceCacheFile'

/**
 * After another database took this one's place (a restore): what the checks
 * kept was compared with, and synced into, the other one. Every source is
 * checked again in full; the changes the user turned down stay.
 */
export function forgetCheckedSources(): void {
  for (const kind of ['lacking', 'changed'] as const) {
    rmSync(dirname(sourceCacheFile(kind, 'any')), {
      recursive: true,
      force: true,
    })
  }
}
