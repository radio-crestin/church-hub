import { useState } from 'react'

import { moveUntouchedColumn } from '../service/moveUntouchedColumn'
import type { WorkspaceColumn } from '../types'

/**
 * Moves the panels of a column a page no longer has by default to the right of
 * `centerId`, on a device that arranged other panels but never that one. Call
 * it above the `<Workspace>` it belongs to (and above any early return).
 */
export function useUntouchedColumnMigration(
  workspaceId: string,
  former: WorkspaceColumn,
  centerId: string,
): void {
  useState(() => moveUntouchedColumn(workspaceId, former, centerId))
}
