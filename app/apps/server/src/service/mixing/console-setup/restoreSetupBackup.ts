import { sceneReader } from './mixer/sceneReader'
import { reloadedFxParams } from './reloadedFxParams'
import { changedSettings } from './settings/changedSettings'
import { toConsoleChanges } from './toConsoleChanges'
import type { Setting } from './types'
import { applyTracked } from '../changes/applyTracked'
import type { TrackedResult } from '../changes/types'
import type { ConsoleKind } from '../types'

/**
 * Writes back what the backup had for each parameter the setup wrote, where
 * the console differs from it now (an X Air effect put back with all its
 * parameters, after its type), in one change group (a person's undo, so
 * no rate limit applies, and no locks: it puts a layout back, it isn't a
 * move to hold). The pair of readSetupBackup; the caller holds the console's turn.
 */
export async function restoreSetupBackup(
  backup: string[],
  written: Setting[],
  current: string[],
  kind: ConsoleKind,
  by: { userId: number | null; agent: string | null },
): Promise<TrackedResult> {
  const read = sceneReader(backup, kind)
  const before = written.flatMap((s): Setting[] => {
    const value = read(s.address)
    return value === undefined ? [] : [{ address: s.address, value }]
  })
  return applyTracked({
    changes: toConsoleChanges(
      reloadedFxParams(changedSettings(current, before, kind), backup, kind),
    ),
    source: 'operator',
    reason: 'Undo console setup',
    ...by,
    lock: false,
  })
}
