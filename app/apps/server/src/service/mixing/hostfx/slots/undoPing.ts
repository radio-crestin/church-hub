import type { UndoResult } from '../../changes/undo/types'
import { undoGroup } from '../../changes/undo/undoGroup'
import type { ToolCaller } from '../../mcp/types'
import { upsertSlot } from '../store/upsertSlot'
import type { HostFxSlot } from '../types'

/**
 * Puts back what a slot's latency ping changed (its change-log group, undone
 * whatever moved since), and forgets the ping once all of it is back.
 */
export async function undoPing(
  slot: HostFxSlot,
  caller: ToolCaller,
): Promise<UndoResult | null> {
  if (!slot.pingGroupId) return null
  const result = await undoGroup(slot.pingGroupId, {
    force: true,
    userId: caller.userId,
    agent: caller.agent,
  })
  if (!result?.failed) {
    upsertSlot({ ...slot, pingGroupId: null, updatedAt: Date.now() })
  }
  return result
}
