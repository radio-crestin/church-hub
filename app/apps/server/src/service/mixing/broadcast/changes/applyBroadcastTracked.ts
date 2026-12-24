import { randomUUID } from 'node:crypto'

import { commitBroadcast } from './commitBroadcast'
import { guardBroadcast } from './guardBroadcast'
import { inBroadcastTurn } from './inBroadcastTurn'
import { logBroadcastWrites } from './logBroadcastWrites'
import { readBroadcastValue } from './readBroadcastValue'
import type { BroadcastApply } from './types'
import { writeBroadcastValue } from './writeBroadcastValue'
import { countAutomationWrites } from '../../changes/guard/automationWrites'
import { lockParameter } from '../../changes/locks/lockParameter'
import { mixValueKey } from '../../changes/mixValueKey'
import type { TrackedResult } from '../../changes/types'
import { mixingLogger } from '../../logger'
import { VIRTUAL_MIXER } from '../../mixers/consoleTag'
import { emitMixingEvent } from '../../mixingEvents'
import { readBroadcastState } from '../store/readBroadcastState'

/**
 * applyTracked for the virtual mixer's broadcast mix: the assistant's and automation's changes are checked first
 * while on air (guardBroadcast: those refused are skipped); the rest go to the mix together, one new setup and one
 * live state (commitBroadcast); each is logged in one group with the value it replaced. An operator's write locks
 * what it wrote from automation. Throws what the mix refused (a node that isn't there, a setup it can't run): nothing
 * written, nothing logged. `undoOf[i]`: the change `changes[i]` undoes.
 */
export function applyBroadcastTracked(
  input: BroadcastApply,
  undoOf: (number | null)[] = [],
): Promise<TrackedResult> {
  return inBroadcastTurn(() => applyBroadcastNow(input, undoOf))
}

/** applyBroadcastTracked inside a broadcast turn already taken (an undo, a restore). */
export async function applyBroadcastNow(
  input: BroadcastApply,
  undoOf: (number | null)[] = [],
): Promise<TrackedResult> {
  const groupId = input.groupId ?? randomUUID()
  const saved = readBroadcastState()
  const befores = input.changes.map((change) =>
    readBroadcastValue(saved, change),
  )
  const skips = guardBroadcast(input, befores, saved)
  const allowed = input.changes.filter((_, i) => skips[i] === null)
  if (allowed.length > 0) {
    const draft = structuredClone(saved)
    for (const change of allowed) writeBroadcastValue(draft, change)
    await commitBroadcast(saved, draft)
  }
  const now = readBroadcastState()
  const logged = logBroadcastWrites({
    input,
    groupId,
    writes: allowed.map((change) => ({
      change,
      before: befores[input.changes.indexOf(change)] ?? null,
      after: readBroadcastValue(now, change),
    })),
    skipped: input.changes.flatMap((change, i) => {
      const skip = skips[i]
      return skip ? [{ change, before: befores[i] ?? null, skip }] : []
    }),
    undoOf,
  })
  if (logged.skipped.length > 0) {
    mixingLogger.info('Skipped broadcast mix changes', {
      source: input.source,
      skipped: logged.skipped.map((c) => [c.change, c.skipReason]),
    })
  }
  if (input.source === 'operator') {
    for (const change of allowed) lockParameter(change.target, change.param)
  }
  if (input.source === 'ai' || input.source === 'automation') {
    const keys = allowed.map((c) => mixValueKey(c.target, c.param))
    countAutomationWrites(keys, input.source === 'ai')
  }
  if (logged.touched && !logged.quiet) emitMixingEvent({ type: 'changes' })
  // Its pages read the new setup once: after a drag, not on each of its moves.
  if (allowed.length > 0 && (!input.gesture || input.gesture.end)) {
    emitMixingEvent({ type: 'broadcast' })
  }
  return {
    groupId,
    mixer: VIRTUAL_MIXER,
    applied: logged.applied,
    skipped: logged.skipped,
    failed: null,
  }
}
