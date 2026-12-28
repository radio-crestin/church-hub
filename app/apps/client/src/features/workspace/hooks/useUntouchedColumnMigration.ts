import { useState } from 'react'

import { moveUntouchedColumn } from '../service/moveUntouchedColumn'
import type { WorkspaceColumn, WorkspaceLayout } from '../types'

/**
 * Moves the panels of a column a page no longer has by default to where
 * `fallback`, its default now, puts them, on a device that arranged other panels but never that one. Call it
 * above the `<Workspace>` it belongs to (and above any early return).
 */
export function useUntouchedColumnMigration(
  workspaceId: string,
  former: WorkspaceColumn,
  fallback: WorkspaceLayout,
): void {
  useState(() => moveUntouchedColumn(workspaceId, former, fallback))
}
