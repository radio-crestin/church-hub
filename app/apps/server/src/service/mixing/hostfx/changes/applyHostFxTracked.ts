import { randomUUID } from 'node:crypto'

import { logHostFxWrites } from './logHostFxWrites'
import { readHostFxValue } from './readHostFxValue'
import type { HostFxValue, HostFxWrite, HostFxWriter } from './types'
import { writeHostFxValue } from './writeHostFxValue'
import type { TrackedResult } from '../../changes/types'
import { VIRTUAL_MIXER } from '../../mixers/consoleTag'
import { inSlotTurn } from '../locks/inSlotTurn'

export interface HostFxApply extends HostFxWriter {
  changes: HostFxValue[]
  /** Changes sharing a group are undone together; made when omitted. */
  groupId?: string
}

/**
 * applyTracked for the virtual mixer's Host FX: writes each value in its
 * slot's turn, in order, reading it before and after, and logs those that
 * moved as one group with the value each replaced. Stops at the first write
 * that fails (`failed`). `undoOf[i]`: the change `changes[i]` undoes.
 */
export async function applyHostFxTracked(
  input: HostFxApply,
  undoOf: number[] = [],
): Promise<TrackedResult> {
  const groupId = input.groupId ?? randomUUID()
  const writes: HostFxWrite[] = []
  const undoes: (number | null)[] = []
  let failed: TrackedResult['failed'] = null
  for (const [i, change] of input.changes.entries()) {
    const { console: consoleId, slot } = change.target
    try {
      await inSlotTurn(consoleId, slot, async () => {
        const before = await readHostFxValue(change)
        await writeHostFxValue(change)
        writes.push({ change, before, after: await readHostFxValue(change) })
        undoes.push(undoOf[i] ?? null)
      })
    } catch (error) {
      failed = {
        change,
        error: error instanceof Error ? error.message : String(error),
      }
      break
    }
  }
  const applied = logHostFxWrites(writes, { writer: input, groupId }, undoes)
  return { groupId, mixer: VIRTUAL_MIXER, applied, skipped: [], failed }
}
