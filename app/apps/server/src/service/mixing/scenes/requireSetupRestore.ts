import type { Permission } from '../../users'
import { MixingPermissionError } from '../console/mixingErrors'

/**
 * A restore with its setup (a scene's, or a moment's) writes routing, +48V
 * and the console's settings, so it needs `mixing.setup`, as writing them
 * one by one does; a dry run only says what it would write.
 */
export function requireSetupRestore(
  { withSetup, dryRun }: { withSetup?: boolean; dryRun?: boolean },
  permissions: readonly Permission[],
): void {
  if (!withSetup || dryRun || permissions.includes('mixing.setup')) return
  throw new MixingPermissionError(
    "Restoring the console's setup (routing, +48V, its own settings) needs the mixing.setup permission",
  )
}
