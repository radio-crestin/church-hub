import { takeScene } from '../scenes/takeSnapshot'
import type { MixScene } from '../scenes/types'

/**
 * A full backup of the connected console, now (one is also made on each
 * connect). AI Mixing: osc_backup_create.
 */
export function createConsoleBackup(
  input: { name?: string } = {},
): Promise<MixScene> {
  return takeScene({ kind: 'backup', name: input.name })
}
