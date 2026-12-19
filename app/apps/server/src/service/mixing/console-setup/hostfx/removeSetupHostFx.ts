import { MixingConflictError } from '../../console/mixingErrors'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { removeHostFxSlot } from '../../hostfx/slots/removeHostFxSlot'
import { readSlots } from '../../hostfx/store/readSlots'
import type { ToolCaller } from '../../mcp/types'
import type { ConsoleSetup } from '../types'

/**
 * Removes the Host FX the setup added that are still there, each in its own
 * routing turn, before the console is put back: each puts back what it
 * changed, so the setup's own values are what undo then finds. A slot that
 * keeps values to put back (the console refused some) stops the undo.
 */
export async function removeSetupHostFx(
  setup: ConsoleSetup,
  caller: ToolCaller,
): Promise<string[]> {
  const added = (setup.plan.hostFx ?? []).filter((h) => h.added)
  if (added.length === 0) return []
  const there = new Set(readSlots(activeConsoleId()).map((s) => s.slotId))
  const removed: string[] = []
  for (const h of added.filter((x) => there.has(x.slotId))) {
    const result = await removeHostFxSlot(h.slotId, caller)
    if (!result.complete)
      throw new MixingConflictError(
        `Console setup ${setup.id} is not undone: Host FX "${h.name}" could not put back all it changed${result.failed ? ` (${result.failed.error})` : ''}. Undo again once the console answers.`,
      )
    removed.push(h.slotId)
  }
  return removed
}
