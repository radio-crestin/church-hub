import type { MixWriter } from './types'
import { restoreScene } from '../scenes/restoreScene'
import type { RestoreResult } from '../scenes/types'

/**
 * Writes a whole snapshot or backup to the connected console (the one it
 * came from or another of its family), as one change you can undo.
 * AI Mixing: osc_push_snapshot.
 */
export function pushSnapshot(
  id: number,
  writer: MixWriter,
): Promise<RestoreResult> {
  return restoreScene(id, {}, writer)
}
