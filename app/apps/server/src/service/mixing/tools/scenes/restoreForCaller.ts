import type { z } from 'zod'

import type { restoreInput } from './schemas'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { requireSetupRestore } from '../../scenes/requireSetupRestore'
import { restoreScene } from '../../scenes/restoreScene'

/**
 * Restores a snapshot or backup for a tool's caller, through the safety
 * rules for its source, as one change group an undo takes back.
 */
export function restoreForCaller(
  {
    id,
    strips,
    categories,
    withSetup,
    dryRun,
    reason,
  }: z.infer<typeof restoreInput>,
  caller: ToolCaller,
) {
  requireSetupRestore({ withSetup, dryRun }, caller.permissions)
  return restoreScene(
    id,
    { strips, categories, withSetup, dryRun },
    writerOf(caller, reason ?? null),
  )
}
